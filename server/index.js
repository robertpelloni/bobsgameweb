/**
 * bob's game - Multiplayer WebSocket Server
 *
 * Handles room management, matchmaking, chat, game state sync,
 * leaderboard persistence, and tournament bracket generation.
 *
 * Uses Socket.io for real-time bidirectional communication.
 * Leaderboards are persisted to a local JSON file (leaderboards.json).
 */

import fs from "fs";
import { createServer } from "http";
import path from "path";
import { Server } from "socket.io";
import { fileURLToPath } from "url";
import pako from "pako";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resolve the canonical semantic version string from the root `VERSION.md`
 * (single source of truth), falling back gracefully if deployed standalone
 * without the parent directory.
 */
function resolveServerVersion() {
	const candidates = [
		path.resolve(__dirname, "..", "VERSION.md"),
		path.resolve(__dirname, "VERSION.md"),
	];
	for (const candidate of candidates) {
		try {
			if (fs.existsSync(candidate)) {
				const raw = fs.readFileSync(candidate, "utf-8").trim();
				if (raw) return raw.replace(/^v/i, "");
			}
		} catch {
			// Ignore read errors and fall through to next candidate
		}
	}
	return "3.0.36";
}

const SERVER_VERSION = resolveServerVersion();
const HOST = process.env.HOST || "0.0.0.0";
const PORT = parseInt(process.env.PORT || "6065", 10);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

// Optional live OpenAI integration on Hetzner Cloud (`ws.bobsgame.com`),
// eliminating the need for any separate local AI proxy server.
let openai = null;
(async () => {
	if (!process.env.OPENAI_API_KEY) return;
	try {
		const mod = await import("openai");
		const OpenAIClient = mod.default || mod.OpenAI;
		openai = new OpenAIClient({ apiKey: process.env.OPENAI_API_KEY });
		console.log("[AI] OpenAI initialized on unified Hetzner backend.");
	} catch (err) {
		console.warn("[AI] OpenAI SDK unavailable; running deterministic mock fallback:", err?.message || err);
	}
})();

// ——— LanceDB Vector Memory (persistent NPC memory) ———
// Provides semantic memory search/store for NPC dialogue and chat endpoints.
// Uses the existing `memories` table at `/opt/bobsgameweb/data/lancedb/`.
let lancedb = null;
let memoriesTable = null;
(async () => {
	try {
		const mod = await import("@lancedb/lancedb");
		lancedb = mod.default || mod;
		// Prefer `server-data/lancedb` — moved OUT of the client `publicDir: 'data'` so a clean
		// `vite build` can never copy the ~2.2 GB vector memory into the shipped web bundle.
		// Fall back to legacy `data/lancedb` for deployments that still keep it there (e.g. the
		// Hetzner server at `/opt/bobsgameweb/data/lancedb`). `connect()` will CREATE a missing dir
		// (silently losing memories), so we check existence explicitly rather than try/catch.
		const serverDataLance = path.resolve(__dirname, "..", "server-data", "lancedb");
		const legacyDataLance = path.resolve(__dirname, "..", "data", "lancedb");
		const lancedbPath = fs.existsSync(serverDataLance) ? serverDataLance : legacyDataLance;
		const db = await lancedb.connect(lancedbPath);
		const tables = await db.tableNames();
		// Prefer memories_v2 (clean table); fall back to memories (may have corrupted fragments)
		const tableName = tables.includes("memories_v2") ? "memories_v2" : tables.includes("memories") ? "memories" : null;
		if (tableName) {
			try {
				memoriesTable = await db.openTable(tableName);
				const count = await memoriesTable.countRows();
				console.log(`[Memory] LanceDB connected: ${count} memories in '${tableName}' table.`);
			} catch (e) {
				console.warn(`[Memory] Table '${tableName}' is corrupted, creating fresh 'memories_v2':`, e?.message?.slice(0, 100));
				try {
					memoriesTable = await db.createTable("memories_v2", [{
						vector: new Array(384).fill(0),
						text: "System: bob's game NPC memory initialized.",
						heat_score: 1.0,
						last_accessed_at: Date.now(),
						timestamp: Date.now(),
						metadata: "{}",
					}]);
					console.log("[Memory] Created fresh 'memories_v2' table.");
				} catch (e2) {
					console.warn("[Memory] Failed to create fallback table:", e2?.message || e2);
				}
			}
		} else {
			// No memory table exists; create one
			try {
				memoriesTable = await db.createTable("memories_v2", [{
					vector: new Array(384).fill(0),
					text: "System: bob's game NPC memory initialized.",
					heat_score: 1.0,
					last_accessed_at: Date.now(),
					timestamp: Date.now(),
					metadata: "{}",
				}]);
				console.log("[Memory] Created fresh 'memories_v2' table.");
			} catch (e) {
				console.warn("[Memory] Failed to create table:", e?.message || e);
			}
		}
	} catch (err) {
		console.warn("[Memory] LanceDB unavailable:", err?.message || err);
	}
})();

// ============================================================
// Semantic Embedding (sentence-transformers via ONNX)
// Uses all-MiniLM-L6-v2 (384-dim) for real vector similarity.
// Lazy-loads on first use to avoid blocking server startup.
// ============================================================
let _embedder = null;
let _embedderLoading = null;

async function getEmbedder() {
	if (_embedder) return _embedder;
	if (_embedderLoading) return _embedderLoading;
	_embedderLoading = (async () => {
		try {
			const { pipeline } = await import("@xenova/transformers");
			// all-MiniLM-L6-v2 produces 384-dim embeddings, matching our LanceDB schema
			_embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
			console.log("[Memory] Semantic embedder loaded (all-MiniLM-L6-v2, 384-dim)");
			return _embedder;
		} catch (e) {
			console.warn("[Memory] Embedder unavailable, falling back to keyword search:", e?.message || e);
			_embedderLoading = null;
			return null;
		}
	})();
	return _embedderLoading;
}

async function embedText(text) {
	const embedder = await getEmbedder();
	if (!embedder) return null;
	try {
		const output = await embedder(String(text || ""), { pooling: "mean", normalize: true });
		return Array.from(output.data);
	} catch (e) {
		console.warn("[Memory] Embed error:", e?.message || e);
		return null;
	}
}

/**
 * Cosine similarity between two vectors (both assumed normalized).
 */
function cosineSimilarity(a, b) {
	if (!a || !b || a.length !== b.length) return 0;
	let dot = 0;
	for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
	return dot;
}

/**
 * Search lancedb memories by semantic vector similarity.
 * Falls back to keyword overlap if the embedding model is unavailable.
 * Returns top-K memories ranked by cosine similarity + heat_score + recency boost.
 */
async function searchMemories(query, limit = 5) {
	if (!memoriesTable) return [];
	try {
		const q = String(query || "").trim();
		if (!q) return [];

		// Try semantic search first
		const queryVec = await embedText(q);
		if (queryVec) {
			const rows = await memoriesTable.query().limit(500).toArray();
			const scored = rows.map((r) => {
				const vec = Array.isArray(r.vector) ? r.vector : JSON.parse(r.vector || "[]");
				const sim = cosineSimilarity(queryVec, vec);
				// Blend: 70% semantic similarity + 20% heat + 10% recency
				const heat = (r.heat_score || 0) / 10;
				const recency = (r.last_accessed_at || 0) / 1e12 / 100;
				return { ...r, _score: sim * 0.7 + heat * 0.2 + recency * 0.1 };
			});
			scored.sort((a, b) => b._score - a._score);
			return scored.filter((r) => r._score > 0.1).slice(0, limit);
		}

		// Fallback: keyword overlap (original behavior)
		const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 2).slice(0, 10);
		if (words.length === 0) return [];
		const rows = await memoriesTable.query().limit(200).toArray();
		const scored = rows.map((r) => {
			const text = String(r.text || "").toLowerCase();
			let overlap = 0;
			for (const w of words) {
				if (text.includes(w)) overlap++;
			}
			return { ...r, _score: overlap * 10 + (r.heat_score || 0) + (r.last_accessed_at || 0) / 1e12 };
		});
		scored.sort((a, b) => b._score - a._score);
		return scored.filter((r) => r._score > 0).slice(0, limit);
	} catch (e) {
		console.warn("[Memory] Search error:", e?.message || e);
		return [];
	}
}

/**
 * Store a new memory in lancedb with a zero-vector placeholder.
 * (Full semantic search requires an embedding model; keyword search works now.)
 */
async function storeMemory(text, metadata = {}) {
	if (!memoriesTable) return false;
	try {
		const now = Date.now();
		// Generate a real semantic embedding for the memory text
		const vec = await embedText(text) || new Array(384).fill(0);
		await memoriesTable.add([
			{
				vector: vec,
				text: String(text || "").slice(0, 1000),
				heat_score: 1.0,
				last_accessed_at: now,
				timestamp: now,
				metadata: JSON.stringify(metadata),
			},
		]);
		return true;
	} catch (e) {
		console.warn("[Memory] Store error:", e?.message || e);
		return false;
	}
}

function readJsonBody(req) {
	return new Promise((resolve, reject) => {
		let body = "";
		req.on("data", (chunk) => {
			body += chunk;
			if (body.length > 2_000_000) {
				reject(new Error("Payload too large"));
				req.destroy();
			}
		});
		req.on("end", () => {
			try {
				resolve(body ? JSON.parse(body) : {});
			} catch {
				reject(e);
			}
		});
		req.on("error", reject);
	});
}

// ============================================================
// Leaderboard Persistence
// ============================================================

const LEADERBOARD_FILE = path.join(__dirname, "leaderboards.json");

/**
 * Load leaderboard data from disk.
 * Returns an object keyed by game mode (marathon, sprint, ultra),
 * each containing an array of score entries sorted descending.
 */
function loadLeaderboards() {
	try {
		if (fs.existsSync(LEADERBOARD_FILE)) {
			const data = fs.readFileSync(LEADERBOARD_FILE, "utf-8");
			return JSON.parse(data);
		}
	} catch (e) {
		console.error("Failed to load leaderboards:", e);
	}
	return { marathon: [], sprint: [], ultra: [] };
}

/**
 * Save leaderboard data to disk (JSON format).
 */
function saveLeaderboards(leaderboards) {
	try {
		fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(leaderboards, null, 2));
	} catch (e) {
		console.error("Failed to save leaderboards:", e);
	}
}

const leaderboards = loadLeaderboards();

// ============================================================
// Player Profile Persistence
// ============================================================

const PROFILES_FILE = path.join(__dirname, "profiles.json");

function loadProfiles() {
	try {
		if (fs.existsSync(PROFILES_FILE)) {
			return JSON.parse(fs.readFileSync(PROFILES_FILE, "utf-8"));
		}
	} catch (e) {
		console.error("Failed to load profiles:", e);
	}
	return {};
}

function saveProfiles(profiles) {
	try {
		fs.writeFileSync(PROFILES_FILE, JSON.stringify(profiles, null, 2));
	} catch (e) {
		console.error("Failed to save profiles:", e);
	}
}

const profiles = loadProfiles();

// Auto-save profiles every 60 seconds
setInterval(() => {
	saveProfiles(profiles);
}, 60000);

// ============================================================
// Elo Rating System
// ============================================================

const DEFAULT_ELO = 1000;
const K_FACTOR = 32;

function calculateNewRatings(winnerElo, loserElo) {
	const expectedWinner = 1 / (1 + 10 ** ((loserElo - winnerElo) / 400));
	const expectedLoser = 1 / (1 + 10 ** ((winnerElo - loserElo) / 400));

	const newWinnerElo = winnerElo + K_FACTOR * (1 - expectedWinner);
	const newLoserElo = loserElo + K_FACTOR * (0 - expectedLoser);

	return {
		winnerElo: Math.round(newWinnerElo),
		loserElo: Math.round(newLoserElo),
	};
}

// ============================================================
// Map Persistence
// ============================================================

const MAPS_DIR = path.join(__dirname, "maps");
if (!fs.existsSync(MAPS_DIR)) fs.mkdirSync(MAPS_DIR);

const DB_FILE = path.join(__dirname, "rpg_database.json");
const CHARS_DIR = path.join(__dirname, "characters");
if (!fs.existsSync(CHARS_DIR)) fs.mkdirSync(CHARS_DIR);

const ACHIEVEMENTS_DIR = path.join(__dirname, "achievement_profiles");
if (!fs.existsSync(ACHIEVEMENTS_DIR)) fs.mkdirSync(ACHIEVEMENTS_DIR);

const EmuStates_DIR = path.join(__dirname, "emulator_states");
if (!fs.existsSync(EmuStates_DIR)) fs.mkdirSync(EmuStates_DIR);

function getMapPath(mapId) {
	return path.join(MAPS_DIR, `map_${mapId}.json`);
}

// ============================================================
// Server Setup
// ============================================================

const httpServer = createServer((req, res) => {
	const url = req.url || "/";

	// =========================================================================
	// Universal HTTP CORS & Preflight Middleware
	// =========================================================================
	// WHAT: Attaches `Access-Control-Allow-*` headers to every HTTP REST route
	//       (`/healthz`, `/api/status`, `/stats`, `/maps/*`, `/players/*`,
	//       `/leaderboards`) and short-circuits `OPTIONS` preflight requests.
	// WHY:  Previously, CORS was configured only on the Socket.io instance
	//       (`new Server(httpServer, { cors })`), which only intercepts
	//       `/socket.io/*` paths. Direct browser `fetch()` requests from Vite
	//       (`localhost:3000`) or `https://bobsgame.com` to port `6065` failed
	//       browser CORS checks on REST endpoints and `PUT` preflights.
	const reqOrigin = req.headers.origin;
	if (ALLOWED_ORIGIN === "*") {
		res.setHeader("Access-Control-Allow-Origin", "*");
	} else if (
		reqOrigin &&
		(ALLOWED_ORIGIN.split(",").map((s) => s.trim()).includes(reqOrigin) ||
			/^https:\/\/([a-z0-9-]+\.)?bobsgame\.com$/i.test(reqOrigin))
	) {
		res.setHeader("Access-Control-Allow-Origin", reqOrigin);
		res.setHeader("Vary", "Origin");
	} else {
		res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
	}
	res.setHeader(
		"Access-Control-Allow-Methods",
		"GET, POST, PUT, DELETE, OPTIONS",
	);
	res.setHeader(
		"Access-Control-Allow-Headers",
		"Content-Type, Authorization, X-Requested-With",
	);
	if (req.method === "OPTIONS") {
		res.writeHead(204);
		res.end();
		return;
	}

	if (url === "/" || url.startsWith("/?")) {
		res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
		res.end("bob's game backend is running\n");
		return;
	}

	if (
		url === "/healthz" ||
		url.startsWith("/healthz?") ||
		url === "/api/status" ||
		url.startsWith("/api/status?")
	) {
		const payload = {
			ok: true,
			status: "ok",
			service: "bobsgameweb-socket-server",
			version: SERVER_VERSION,
			openaiConfigured: openai !== null,
			memoryEnabled: memoriesTable !== null,
			port: PORT,
			uptime: Math.floor(process.uptime()),
			connections: typeof io !== "undefined" ? io.engine.clientsCount : 0,
			rooms: typeof rooms !== "undefined" ? rooms.size : 0,
			time: Date.now(),
		};
		res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
		res.end(JSON.stringify(payload));
		return;
	}

	// ---- Memory API (LanceDB vector memory) ----
	if (req.method === "GET" && url.split("?")[0] === "/api/memory") {
		const u = new URL(req.url, `http://${req.headers.host}`);
		const q = u.searchParams.get("q") || "";
		const limit = parseInt(u.searchParams.get("limit") || "5", 10);
		searchMemories(q, limit).then((results) => {
			res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
			res.end(JSON.stringify({ ok: true, query: q, count: results.length, results }));
		}).catch(() => {
			res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
			res.end(JSON.stringify({ ok: false, error: "Memory search failed" }));
		});
		return;
	}
	if (req.method === "POST" && url === "/api/memory") {
		readJsonBody(req)
			.then(async (body) => {
				const text = String(body.text || "").slice(0, 1000);
				const metadata = body.metadata || {};
				const ok = await storeMemory(text, metadata);
				res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
				res.end(JSON.stringify({ ok, stored: ok }));
			})
			.catch(() => {
				res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
				res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
			});
		return;
	}

	// ---- Unified Generative AI Routes (Live Hetzner Cloud) ----
	if (req.method === "POST" && (url === "/api/generate/sprite" || url === "/api/generate/tileset")) {
		const kind = url.endsWith("/sprite") ? "sprite" : "tileset";
		readJsonBody(req)
			.then(async (body) => {
				const prompt = String(body.prompt || "").slice(0, 500);
				if (openai) {
					try {
						const prefix =
							kind === "sprite"
								? "Create a pixel art sprite sheet on a transparent background for a 2D video game. "
								: "Create a seamless 2D pixel art tilemap grid for a video game environment. ";
						const response = await openai.images.generate({
							model: "dall-e-3",
							prompt: prefix + prompt,
							n: 1,
							size: "1024x1024",
							response_format: "b64_json",
						});
						res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
						res.end(
							JSON.stringify({
								success: true,
								type: kind,
								prompt,
								message: "Successfully generated via OpenAI.",
								imageUrl: `data:image/png;base64,${response.data[0].b64_json}`,
							}),
						);
						return;
					} catch (e) {
						console.error(`[AI] OpenAI ${kind} error:`, e?.message || e);
					}
				}
				res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
				res.end(
					JSON.stringify({
						success: true,
						type: kind,
						prompt,
						message: "Mock payload from unified Hetzner backend.",
						imageUrl:
							kind === "sprite"
								? "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
								: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
					}),
				);
			})
			.catch(() => {
				res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
				res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
			});
		return;
	}

	if (req.method === "POST" && url === "/api/generate/dialogue") {
		readJsonBody(req)
			.then(async (body) => {
				const prompt = String(body.prompt || "").slice(0, 500);
				const characterName = String(body.characterName || "Villager").slice(0, 64);
				// Retrieve relevant NPC memories for contextual dialogue
				const memories = await searchMemories(`${characterName} ${prompt}`, 3);
				const memoryContext = memories.length > 0
					? `\nRelevant memories: ${memories.map((m) => m.text).join(" | ")}`
					: "";
				if (openai) {
					try {
						const response = await openai.chat.completions.create({
							model: "gpt-4o-mini",
							messages: [
								{
									role: "system",
									content: `You are an NPC named ${characterName} in 'bob's game'. Return JSON {"lines": ["..."]} with 3-5 short lines of dialogue.${memoryContext}`,
								},
								{ role: "user", content: prompt },
							],
							response_format: { type: "json_object" },
						});
						const content = JSON.parse(response.choices[0].message.content || "{}");
						const lines = content.lines || content.dialogue || Object.values(content)[0];
						// Store interaction as a memory for future context
						await storeMemory(`${characterName}: ${Array.isArray(lines) ? lines.join(" ") : String(lines)}`, { characterName, prompt });
						res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
						res.end(
							JSON.stringify({
								success: true,
								type: "dialogue",
								characterName,
								lines: Array.isArray(lines) ? lines : [String(lines || "")],
							}),
						);
						return;
					} catch (e) {
						console.error("[AI] OpenAI dialogue error:", e?.message || e);
					}
				}
				res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
				res.end(
					JSON.stringify({
						success: true,
						type: "dialogue",
						characterName,
						lines: [
							`Hello! I am ${characterName}.`,
							`You asked about: ${prompt}`,
							"Welcome to bob's game!",
						],
					}),
				);
			})
			.catch(() => {
				res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
				res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
			});
		return;
	}

	if (req.method === "POST" && url === "/api/chat") {
		readJsonBody(req)
			.then(async (body) => {
				const prompt = String(body.prompt || "").slice(0, 500);
				const characterName = String(body.characterName || "NPC").slice(0, 64);
				const persona = String(body.persona || "A character in the game 'bob's game'.").slice(0, 300);
				const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
				// Retrieve relevant NPC memories for contextual chat
				const memories = await searchMemories(`${characterName} ${prompt}`, 3);
				const memoryContext = memories.length > 0
					? `\nRelevant memories: ${memories.map((m) => m.text).join(" | ")}`
					: "";
				if (openai) {
					try {
						const messages = [
							{ role: "system", content: `You are ${characterName}. ${persona} Keep responses brief (1-2 sentences).${memoryContext}` },
							...history.map((h) => ({
								role: h?.role === "assistant" ? "assistant" : "user",
								content: String(h?.content || "").slice(0, 300),
							})),
							{ role: "user", content: prompt },
						];
						const response = await openai.chat.completions.create({
							model: "gpt-4o-mini",
							messages,
							max_tokens: 120,
						});
						// Store interaction as a memory for future context
						await storeMemory(`${characterName}: ${response.choices[0].message.content}`, { characterName, prompt });
						res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
						res.end(
							JSON.stringify({
								success: true,
								characterName,
								response: response.choices[0].message.content,
							}),
						);
						return;
					} catch (e) {
						console.error("[AI] OpenAI chat error:", e?.message || e);
					}
				}
				res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
				res.end(
					JSON.stringify({
						success: true,
						characterName,
						response: `${characterName}: "I heard you say '${prompt}'—welcome to the neighborhood!"`,
					}),
				);
			})
			.catch(() => {
				res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
				res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
			});
		return;
	}

	// ---- Map API ----
	if (url.startsWith("/maps/")) {
		const mapId = url.split("/")[2]?.split("?")[0];
		const mapPath = getMapPath(mapId);

		if (req.method === "GET") {
			if (!fs.existsSync(mapPath)) {
				res.writeHead(404, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ ok: false, error: "Map not found" }));
				return;
			}
			try {
				const data = fs.readFileSync(mapPath, "utf-8");
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(data);
			} catch {
				res.writeHead(500, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ ok: false, error: "Failed to read map" }));
			}
			return;
		}

		if (req.method === "PUT") {
			let body = "";
			req.on("data", (chunk) => {
				body += chunk;
			});
			req.on("end", () => {
				try {
					const parsed = JSON.parse(body);
					// Validate minimum structure
					if (!parsed.id || !parsed.name || !parsed.tiles) {
						res.writeHead(400, { "Content-Type": "application/json" });
						res.end(
							JSON.stringify({
								ok: false,
								error: "Missing required fields: id, name, tiles",
							}),
						);
						return;
					}
					fs.writeFileSync(mapPath, JSON.stringify(parsed, null, 2));
					console.log(`Map saved: ${mapId} (${parsed.name})`);
					res.writeHead(200, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: true, mapId: mapId }));
				} catch {
					res.writeHead(400, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
				}
			});
			return;
		}

		res.writeHead(405, { "Content-Type": "application/json" });
		res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
		return;
	}

	// ---- Map manifest ----
	if (url === "/maps" || url.startsWith("/maps?")) {
		if (req.method === "GET") {
			try {
				const files = fs
					.readdirSync(MAPS_DIR)
					.filter((f) => f.endsWith(".json"));
				const manifest = files.map((f) => {
					const id = f.replace("map_", "").replace(".json", "");
					return { id, path: `/maps/${id}` };
				});
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(JSON.stringify(manifest));
			} catch {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(JSON.stringify([]));
			}
			return;
		}
	}

	// ---- Player Profile API ----
	if (url.startsWith("/players/")) {
		const playerId = decodeURIComponent(url.split("/")[2]?.split("?")[0] || "");
		const profilePath = playerId; // key in profiles object

		if (req.method === "GET") {
			const profile = profiles[profilePath];
			if (!profile) {
				res.writeHead(404, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ ok: false, error: "Profile not found" }));
				return;
			}
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ ok: true, profile }));
			return;
		}

		if (req.method === "PUT") {
			let body = "";
			req.on("data", (chunk) => {
				body += chunk;
			});
			req.on("end", () => {
				try {
					const parsed = JSON.parse(body);
					const name = String(parsed.name || playerId).substring(0, 64);
					profiles[profilePath] = {
						id: profilePath,
						name,
						elo: parsed.elo ?? DEFAULT_ELO,
						wins: parsed.wins ?? 0,
						losses: parsed.losses ?? 0,
						gamesPlayed: parsed.gamesPlayed ?? 0,
						achievements: parsed.achievements ?? [],
						settings: parsed.settings ?? {},
						lastSeen: Date.now(),
					};
					saveProfiles(profiles);
					console.log(`Profile saved: ${name} (${profilePath})`);
					res.writeHead(200, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: true, profile: profiles[profilePath] }));
				} catch {
					res.writeHead(400, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
				}
			});
			return;
		}

		res.writeHead(405, { "Content-Type": "application/json" });
		res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
		return;
	}

	// ---- Leaderboard API ----
	if (url === "/leaderboards" || url.startsWith("/leaderboards?")) {
		if (req.method === "GET") {
			const mode = new URL(url, `http://${req.headers.host}`).searchParams.get(
				"mode",
			);
			if (mode && leaderboards[mode]) {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(
					JSON.stringify({
						ok: true,
						entries: leaderboards[mode].slice(0, 50),
					}),
				);
			} else {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ ok: true, leaderboards }));
			}
			return;
		}
	}

	// ---- Arcade Cabinet High-Scores (IDEAS.md #2) ----
	if (url === "/arcade/highscores" || url.startsWith("/arcade/highscores?")) {
		if (req.method === "GET") {
			const region = new URL(url, `http://${req.headers.host}`).searchParams.get("region");
			const cabinet = new URL(url, `http://${req.headers.host}`).searchParams.get("cabinet");
			const scores = leaderboards[`arcade:${region ?? "global"}:${cabinet ?? "all"}`] ?? [];
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ ok: true, entries: scores.slice(0, 50) }));
			return;
		}
		if (req.method === "POST") {
			let body = "";
			req.on("data", (chunk) => { body += chunk; });
			req.on("end", () => {
				try {
					const data = JSON.parse(body);
					const key = `arcade:${data.region ?? "global"}:${data.cabinet ?? "all"}`;
					if (!leaderboards[key]) leaderboards[key] = [];
					leaderboards[key].push({
						name: data.name ?? "Anonymous",
						score: data.score ?? 0,
						cabinet: data.cabinet ?? "",
						region: data.region ?? "",
						timestamp: Date.now(),
					});
					leaderboards[key].sort((a, b) => b.score - a.score);
					leaderboards[key] = leaderboards[key].slice(0, 100);
					saveLeaderboards(leaderboards);
					res.writeHead(200, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: true, rank: leaderboards[key].findIndex((e) => e.name === (data.name ?? "Anonymous") && e.score === (data.score ?? 0)) + 1 }));
				} catch {
					res.writeHead(400, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
				}
			});
			return;
		}
	}

	// ---- Daily Challenge Leaderboards ----
	// WHY: A date-keyed competitive puzzle board — everyone plays the SAME seeded
	// puzzle each day (seed is derived from the date client-side), and scores land in a
	// `daily:YYYY-MM-DD` bucket so players compete on an even, rotating field.
	if (url === "/daily/highscores" || url.startsWith("/daily/highscores?")) {
		const dateStr =
			new URL(url, `http://${req.headers.host}`).searchParams.get("date") ??
			new Date().toISOString().slice(0, 10);
		const key = `daily:${dateStr}`;
		if (req.method === "GET") {
			const scores = leaderboards[key] ?? [];
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ ok: true, date: dateStr, entries: scores.slice(0, 50) }));
			return;
		}
		if (req.method === "POST") {
			let body = "";
			req.on("data", (chunk) => { body += chunk; });
			req.on("end", () => {
				try {
					const data = JSON.parse(body);
					const d = data.date ?? dateStr;
					const k = `daily:${d}`;
					if (!leaderboards[k]) leaderboards[k] = [];
					leaderboards[k].push({
						name: data.name ?? "Anonymous",
						score: data.score ?? 0,
						lines: data.lines ?? 0,
						timestamp: Date.now(),
					});
					leaderboards[k].sort((a, b) => b.score - a.score);
					leaderboards[k] = leaderboards[k].slice(0, 100);
					saveLeaderboards(leaderboards);
					res.writeHead(200, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: true, rank: leaderboards[k].findIndex((e) => e.name === (data.name ?? "Anonymous") && e.score === (data.score ?? 0)) + 1 }));
				} catch {
					res.writeHead(400, { "Content-Type": "application/json" });
					res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
				}
			});
			return;
		}
	}

	// ---- Stats / Monitoring ----
	if (url === "/stats" || url.startsWith("/stats?")) {
		// Calculate map population
		const mapPop = {};
		for (const p of players.values()) {
			if (p.currentMap) {
				mapPop[p.currentMap] = (mapPop[p.currentMap] || 0) + 1;
			}
		}

		const stats = {
			ok: true,
			service: "bobsgameweb-socket-server",
			version: SERVER_VERSION,
			uptime: Math.floor(process.uptime()),
			memory: {
				rss: Math.floor(process.memoryUsage().rss / 1048576),
				heapUsed: Math.floor(process.memoryUsage().heapUsed / 1048576),
				heapTotal: Math.floor(process.memoryUsage().heapTotal / 1048576),
			},
			connections: io.engine.clientsCount,
			players: players.size,
			rooms: rooms.size,
			tournaments: tournaments.size,
			profiles: Object.keys(profiles).length,
			mapPopulation: mapPop,
			leaderboardEntries: {
				marathon: (leaderboards.marathon || []).length,
				sprint: (leaderboards.sprint || []).length,
				ultra: (leaderboards.ultra || []).length,
			},
			maps: (() => {
				try {
					return fs.readdirSync(MAPS_DIR).filter((f) => f.endsWith(".json"))
						.length;
				} catch {
					return 0;
				}
			})(),
		};
		res.writeHead(200, { "Content-Type": "application/json" });
		res.end(JSON.stringify(stats, null, 2));
		return;
	}

	res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
	res.end(JSON.stringify({ ok: false, error: "Not Found", path: url }));
});

const io = new Server(httpServer, {
	cors: {
		origin: ALLOWED_ORIGIN,
		methods: ["GET", "POST"],
	},
});

/** Active rooms keyed by roomId */
const rooms = new Map();

/** Connected players keyed by socket.id */
const players = new Map();

/** Active tournaments keyed by tournamentId */
const tournaments = new Map();

/** Per-socket rate limiting tracking */
const lastMessageTimes = new Map();

/**
 * Basic rate limiting helper
 * @param {string} socketId
 * @param {string} type
 * @param {number} minIntervalMs
 * @returns {boolean} true if allowed, false if limited
 */
function checkRateLimit(socketId, type, minIntervalMs) {
	const now = Date.now();
	if (!lastMessageTimes.has(socketId)) {
		lastMessageTimes.set(socketId, {});
	}
	const socketTimes = lastMessageTimes.get(socketId);
	const lastTime = socketTimes[type] || 0;
	if (now - lastTime < minIntervalMs) {
		const player = players.get(socketId);
		if (now - (socketTimes.lastLog || 0) > 5000) { // Throttle logging
			console.warn(`[RateLimit] Player ${player?.name || socketId} limited on ${type} (${now - lastTime}ms < ${minIntervalMs}ms)`);
			socketTimes.lastLog = now;
		}
		return false;
	}
	socketTimes[type] = now;
	return true;
}

// ============================================================
// Heartbeat Monitoring (robustness: stale connection cleanup)
// ============================================================

/**
 * Socket.IO's built-in ping/pong handles transport-level liveness, but
 * application-level stalls (e.g. a tab frozen by a long GC pause) can leave
 * ghost connections. This interval sweeps sockets that haven't been seen
 * in HEARTBEAT_TIMEOUT_MS and force-disconnects them.
 *
 * WHY: Without this, stale sockets accumulate in  and ,
 * corrupting room player counts and leaderboard state.
 */
const HEARTBEAT_TIMEOUT_MS = 90_000; // 90s — generous for mobile/slow connections
const lastSeen = new Map(); // socket.id -> timestamp

const heartbeatInterval = setInterval(() => {
    const now = Date.now();
    for (const [socketId, timestamp] of lastSeen) {
        if (now - timestamp > HEARTBEAT_TIMEOUT_MS) {
            const socket = io.sockets.sockets.get(socketId);
            if (socket) {
                console.log(`[Heartbeat] Force-disconnecting stale socket ${socketId} (last seen ${Math.round((now - timestamp) / 1000)}s ago)`);
                socket.disconnect(true);
            }
            lastSeen.delete(socketId);
        }
    }
}, 30_000); // Sweep every 30s

// Clean up interval on server shutdown so Node can exit cleanly
process.on('SIGTERM', () => { clearInterval(heartbeatInterval); });
process.on('SIGINT', () => { clearInterval(heartbeatInterval); });

// ============================================================
// Connection Handler
// ============================================================

io.on("connection", (socket) => {
	console.log("Player connected:", socket.id);
	lastMessageTimes.set(socket.id, {});
	lastSeen.set(socket.id, Date.now());

	// Update lastSeen on any inbound message (application-level heartbeat)
	socket.use((_args, next) => {
		lastSeen.set(socket.id, Date.now());
		next();
	});

	// ----------------------------------------------------------
	// Player Identity
	// ----------------------------------------------------------

	socket.on("setName", (name) => {
		const safeName = String(name || "Player").substring(0, 32);
		// Restore profile ELO if exists
		const existingProfile = profiles[safeName];
		const elo = existingProfile?.elo ?? DEFAULT_ELO;
		const wins = existingProfile?.wins ?? 0;
		const losses = existingProfile?.losses ?? 0;

		players.set(socket.id, {
			id: socket.id,
			name: safeName,
			elo,
			wins,
			losses,
			currentMap: null,
			lastX: undefined,
			lastY: undefined
		});

		// Update profile last seen
		profiles[safeName] = {
			...(existingProfile || {}),
			id: safeName,
			name: safeName,
			elo,
			wins,
			losses,
			lastSeen: Date.now(),
		};

		console.log(
			`Player ${socket.id} set name to ${safeName} (Elo: ${elo}, W: ${wins}, L: ${losses})`,
		);

		// Send profile back to client
		socket.emit("profile", profiles[safeName]);
	});

	// ----------------------------------------------------------
	// Room Listing
	// ----------------------------------------------------------

	socket.on("listRooms", () => {
		const roomList = Array.from(rooms.values())
			.filter((r) => !r.isPrivate)
			.map((r) => ({
				id: r.id,
				name: r.name,
				players: r.players.length,
				maxPlayers: r.maxPlayers,
				hasPassword: r.password !== "",
				gameMode: r.gameMode,
				startLevel: r.startLevel,
				isTournament: r.isTournament,
				state: r.state,
			}));
		socket.emit("roomList", roomList);
	});

	// ----------------------------------------------------------
	// Room Creation
	// ----------------------------------------------------------

	socket.on("createRoom", (options) => {
		// Require authentication
		const player = players.get(socket.id);
		if (!player || !player.name) {
			socket.emit("error", {
				message: "You must set a name before creating rooms",
			});
			return;
		}

		let roomName = "New Room";
		let isPrivate = false;
		let password = "";
		let isTournament = false;
		let gameMode = "marathon";
		let startLevel = 1;

		if (typeof options === "object" && options !== null) {
			roomName = String(options.name || roomName).substring(0, 64);
			isPrivate = Boolean(options.isPrivate);
			password = String(options.password || "");
			isTournament = Boolean(options.isTournament);
			gameMode = String(options.gameMode || "marathon");
			startLevel = Math.max(1, Math.min(20, parseInt(options.startLevel) || 1));
		}

		const roomId = Math.random().toString(36).substring(2, 9);
		const newRoom = {
			id: roomId,
			name: roomName,
			isPrivate: isPrivate,
			password: password,
			isTournament: isTournament,
			gameMode: gameMode,
			startLevel: startLevel,
			players: [socket.id],
			maxPlayers: isTournament ? 8 : 2,
			state: "LOBBY",
			createdAt: Date.now(),
		};
		rooms.set(roomId, newRoom);
		socket.join(roomId);

		// Send back room info (minus password)
		const roomInfo = { ...newRoom };
		delete roomInfo.password;
		roomInfo.playerData = newRoom.players.reduce((acc, pid) => {
			const p = players.get(pid);
			acc[pid] = { name: p?.name || "Unknown", elo: p?.elo || 1000 };
			return acc;
		}, {});

		socket.emit("roomCreated", roomInfo);
		console.log(
			"Room created:",
			roomName,
			roomId,
			isPrivate ? "(Private)" : "",
			isTournament ? "(Tournament)" : "",
		);
	});

	// ----------------------------------------------------------
	// Room Joining
	// ----------------------------------------------------------

	socket.on("joinRoom", (data) => {
		const room = rooms.get(data.id);
		if (!room) {
			socket.emit("error", "Room not found");
			return;
		}

		// Require authentication
		const joiner = players.get(socket.id);
		if (!joiner || !joiner.name) {
			socket.emit("error", {
				message: "You must set a name before joining rooms",
			});
			return;
		}

		const isSpectator = Boolean(data.spectator);

		if (room.password && room.password !== data.password) {
			socket.emit("error", "Invalid password");
			return;
		}

		if (!isSpectator && room.players.length >= room.maxPlayers) {
			socket.emit("error", "Room full");
			return;
		}

		if (!isSpectator) {
			room.players.push(socket.id);
		} else {
			if (!room.spectators) room.spectators = [];
			room.spectators.push(socket.id);
		}

		socket.join(room.id);

		const roomInfo = { ...room };
		delete roomInfo.password;
		roomInfo.playerData = room.players.reduce((acc, pid) => {
			const p = players.get(pid);
			acc[pid] = { name: p?.name || "Unknown", elo: p?.elo || 1000 };
			return acc;
		}, {});

		socket.emit("joinedRoom", roomInfo);

		// Notify others in room
		const playerName = players.get(socket.id)?.name || "Unknown";
		io.to(room.id).emit("chatMessage", {
			message: `${playerName} joined the room${isSpectator ? " as spectator" : ""}`,
			name: "System",
			timestamp: Date.now(),
		});

		io.to(room.id).emit("roomUpdated", {
			playerData: room.players.reduce((acc, pid) => {
				const p = players.get(pid);
				acc[pid] = { name: p?.name || "Unknown", elo: p?.elo || 1000 };
				return acc;
			}, {}),
			spectatorCount: (room.spectators || []).length,
		});

		// If room is now full and not a tournament, start the game
		if (
			!room.isTournament &&
			room.players.length === room.maxPlayers &&
			room.state !== "PLAYING"
		) {
			const seed = Math.floor(Math.random() * 1000000);
			io.to(room.id).emit("gameStart", {
				seed,
				gameMode: room.gameMode,
				startLevel: room.startLevel,
			});
			room.state = "PLAYING";
		}
	});

	// ----------------------------------------------------------
	// Chat Messages (Multi-Channel)
	// ----------------------------------------------------------

	socket.on("chatMessage", (data) => {
		if (!checkRateLimit(socket.id, "chat", 500)) return;

		let { channel, message, to } = data;
		if (typeof message !== "string") return;
		message = message.replace(/<[^>]*>?/gm, "").substring(0, 500); // Basic HTML strip and length limit

		const playerName = players.get(socket.id)?.name || "Unknown";

		if (channel === "global") {
			io.emit("chatMessage", {
				channel,
				name: playerName,
				message,
				timestamp: Date.now(),
			});
		} else if (channel === "room") {
			const room = Array.from(socket.rooms).find((r) => rooms.has(r));
			if (room) {
				io.to(room).emit("chatMessage", {
					channel,
					name: playerName,
					message,
					timestamp: Date.now(),
				});
			}
		} else if (channel === "private" && to) {
			io.to(to).emit("chatMessage", {
				channel,
				name: playerName,
				message,
				from: socket.id,
				timestamp: Date.now(),
			});
		}
	});

	// ----------------------------------------------------------
	// Game State Sync (frame-by-frame state for opponents)
	// ----------------------------------------------------------

	socket.on("frame", (state) => {
		if (!checkRateLimit(socket.id, "frame", 16)) return; // ~60fps

		const room = Array.from(socket.rooms).find((r) => rooms.has(r));
		if (room) {
			socket.to(room).emit("opponentFrame", { id: socket.id, state });
		}
	});

	// RPG world position broadcast
	socket.on("game_frame", (data) => {
		if (!checkRateLimit(socket.id, "game_frame", 33)) return; // ~30fps

		const room = Array.from(socket.rooms).find((r) => rooms.has(r));
		if (room) {
			// Store position first
			const p = players.get(socket.id);
			if (p && data.state) {
				try {
					const state = typeof data.state === "string" ? JSON.parse(data.state) : data.state;
					if (typeof state.x === "number" && isFinite(state.x)) p.rpgX = state.x;
					if (typeof state.y === "number" && isFinite(state.y)) p.rpgY = state.y;
					if (typeof state.dir === "number") p.rpgDir = state.dir;
				} catch {
					/* ignore */
				}
			}

			socket.to(room).emit("game_state", {
				players: Array.from(players.entries()).map(([id, p]) => ({
					id,
					name: p.name || "Player",
					x: p.rpgX ?? 0,
					y: p.rpgY ?? 0,
					color: p.color ?? 0x44aaff,
					dir: p.rpgDir ?? 0,
				})),
			});
		}
	});

	// Chat shorthand (maps to chatMessage)
	socket.on("chat", (data) => {
		const message = typeof data === "string" ? data : data?.message;
		if (!message) return;
		const playerName = players.get(socket.id)?.name || "Player";
		const room = Array.from(socket.rooms).find((r) => rooms.has(r));
		if (room) {
			io.to(room).emit("chat", { from: playerName, message });
		} else {
			io.emit("chat", { from: playerName, message });
		}
	});

	// ============================================================
	// WebRTC Signaling Relay (PeerConnection ↔ Socket.io)
	// Relays offers/answers/ICE candidates between peers in the same room.
	// The server never inspects the SDP/ICE payloads — pure relay.
	// ============================================================
	socket.on("webrtc_offer", (data) => {
		if (!data || typeof data.to !== "string" || !data.offer) return;
		io.to(data.to).emit("webrtc_offer", { from: socket.id, offer: data.offer });
	});

	socket.on("webrtc_answer", (data) => {
		if (!data || typeof data.to !== "string" || !data.answer) return;
		io.to(data.to).emit("webrtc_answer", { from: socket.id, answer: data.answer });
	});

	socket.on("webrtc_candidate", (data) => {
		if (!data || typeof data.to !== "string" || !data.candidate) return;
		io.to(data.to).emit("webrtc_candidate", { from: socket.id, candidate: data.candidate });
	});

	// ----------------------------------------------------------
	// Garbage Routing (multiplayer VS mode)
	// ----------------------------------------------------------

	socket.on("garbage", (amount) => {
		const room = Array.from(socket.rooms).find((r) => rooms.has(r));
		if (room) {
			socket.to(room).emit("garbage", amount);
		}
	});

	// ----------------------------------------------------------
	// Score Reporting & Leaderboards
	// ----------------------------------------------------------

	socket.on("reportScore", (data) => {
		if (!data || !data.mode || typeof data.score !== "number" || !isFinite(data.score)) return;

		const mode = String(data.mode);
		if (!leaderboards[mode]) {
			leaderboards[mode] = [];
		}

		const entry = {
			name: String(data.name || "Unknown").substring(0, 32),
			score: Math.max(0, Math.floor(data.score)),
			lines: Math.max(0, Math.floor(data.lines || 0)),
			time: Math.max(0, data.time || 0),
			elo: players.get(socket.id)?.elo || DEFAULT_ELO,
			replay: data.replay || null, // VOD integration
			date: Date.now(),
		};

		leaderboards[mode].push(entry);
		// Sort descending by score and keep top 100
		leaderboards[mode].sort((a, b) => b.score - a.score);
		leaderboards[mode] = leaderboards[mode].slice(0, 100);

		saveLeaderboards(leaderboards);
		console.log(
			`Score reported: ${entry.name} - ${entry.score} pts (${mode}) | Elo: ${entry.elo} | Has Replay: ${!!entry.replay}`,
		);
	});

	socket.on("getLeaderboard", (mode) => {
		const modeStr = String(mode || "marathon");
		const scores = (leaderboards[modeStr] || []).slice(0, 20);
		socket.emit("leaderboard", { mode: modeStr, scores });
	});

	// ----------------------------------------------------------
	// Collaborative Map Editing
	// ----------------------------------------------------------

	socket.on("editorAction", (action) => {
		const room = Array.from(socket.rooms).find((r) => rooms.has(r));
		if (room) {
			// Broadcast the edit to everyone else in the room
			socket.to(room).emit("editorAction", action);
		}
	});

	// ----------------------------------------------------------
	// MMORPG World Sync
	// ----------------------------------------------------------

	// MMORPG Map/Region Management
	socket.on("joinMap", (mapId) => {
		const player = players.get(socket.id);
		if (!player) return;

		// Leave previous map room if any
		if (player.currentMap) {
			socket.leave(`map_${player.currentMap}`);
		}

		player.currentMap = mapId;
		socket.join(`map_${mapId}`);
		console.log(`[MMO] Player ${player.name} joined map: ${mapId}`);

		// Notify others in the map
		socket.to(`map_${mapId}`).emit("chatMessage", {
			message: `${player.name} entered the area`,
			name: "System",
			timestamp: Date.now()
		});
	});

	socket.on("playerMove", (pos) => {
		if (!checkRateLimit(socket.id, "move", 50)) return; // ~30fps
		if (typeof pos.x !== "number" || !isFinite(pos.x) || typeof pos.y !== "number" || !isFinite(pos.y)) return;

		const player = players.get(socket.id);
		if (player) {
			// Basic speed-hack detection
			if (player.lastX !== undefined) {
				const dx = pos.x - player.lastX;
				const dy = pos.y - player.lastY;
				const distSq = dx * dx + dy * dy;
				if (distSq > 10000) {
					console.warn(`[Anti-Cheat] Player ${player.name} moved too fast!`);
				}
			}
			player.lastX = pos.x;
			player.lastY = pos.y;

			// Broadcast only to players in the same map cluster
			const payload = {
				id: socket.id,
				name: player.name,
				x: pos.x,
				y: pos.y,
			};

			const target = player.currentMap ? socket.to(`map_${player.currentMap}`) : socket.broadcast;

			// Dynamic Compression for high-frequency world sync
			const json = JSON.stringify(payload);
			if (json.length > 512) {
				const compressed = pako.deflate(json);
				target.emit("remotePlayerMove", { c: true, d: compressed });
			} else {
				target.emit("remotePlayerMove", payload);
			}
		}
	});

	socket.on("playerAction", (action) => {
		const player = players.get(socket.id);
		if (player && player.currentMap) {
			socket.to(`map_${player.currentMap}`).emit("remotePlayerAction", {
				id: socket.id,
				type: action.type,
				data: action.data,
			});
		} else {
			socket.broadcast.emit("remotePlayerAction", {
				id: socket.id,
				type: action.type,
				data: action.data,
			});
		}
	});

	// ----------------------------------------------------------
	// AI Asset Generation (MOCK)
	// ----------------------------------------------------------

	socket.on("generateAsset", (data) => {
		const { type, prompt } = data;
		console.log(`[AI] Generating ${type} for prompt: ${prompt}`);

		// In a real implementation, we would call OpenAI DALL-E or Stable Diffusion here
		setTimeout(() => {
			const mockAssetId = `ai_${Date.now()}`;
			const mockUrl = `https://placehold.co/32x48/00ff00/ffffff?text=${encodeURIComponent(prompt)}`;

			socket.emit("assetGenerated", {
				success: true,
				assetId: mockAssetId,
				url: mockUrl,
			});
		}, 2000);
	});

	// ----------------------------------------------------------
	// RPG Database Persistence
	// ----------------------------------------------------------

	socket.on("saveRPGDatabase", (db) => {
		try {
			fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
			console.log("RPG Database saved to disk.");
			socket.emit("rpgDatabaseSaved", { success: true });
		} catch (e) {
			console.error("Failed to save RPG database:", e);
			socket.emit("rpgDatabaseSaved", { success: false, error: e.message });
		}
	});

	socket.on("loadRPGDatabase", () => {
		try {
			if (fs.existsSync(DB_FILE)) {
				const db = JSON.parse(fs.readFileSync(DB_FILE, "utf-8"));
				socket.emit("rpgDatabaseLoaded", { success: true, db });
			} else {
				socket.emit("rpgDatabaseLoaded", {
					success: false,
					error: "Database not found",
				});
			}
		} catch (e) {
			console.error("Failed to load RPG database:", e);
			socket.emit("rpgDatabaseLoaded", { success: false, error: e.message });
		}
	});

	// ----------------------------------------------------------
	// Achievement Snapshot Persistence
	// ----------------------------------------------------------

	socket.on("saveAchievementData", (data) => {
		const identity = data?.identity ?? data?.name;
		const profileId =
			typeof identity === "object" && identity !== null
				? String(identity.profileId || "")
						.substring(0, 128)
						.toLowerCase()
				: "";
		const safeName =
			typeof identity === "object" && identity !== null
				? String(identity.name || "webplayer")
						.substring(0, 64)
						.toLowerCase()
				: String(identity || "webplayer")
						.substring(0, 64)
						.toLowerCase();
		const storageKey = profileId || safeName;
		const snapshot = data?.snapshot || {
			version: SERVER_VERSION,
			stats: {},
			unlockedIds: [],
		};
		try {
			const file = path.join(ACHIEVEMENTS_DIR, `${storageKey}.json`);
			fs.writeFileSync(
				file,
				JSON.stringify(
					{ identity: { profileId, name: safeName }, snapshot },
					null,
					2,
				),
			);
			socket.emit("achievementDataSaved", {
				success: true,
				key: storageKey,
				profileId,
				name: safeName,
			});
		} catch (e) {
			console.error("Failed to save achievement data:", e);
			socket.emit("achievementDataSaved", { success: false, error: e.message });
		}
	});

	socket.on("loadAchievementData", (identity) => {
		try {
			const profileId =
				typeof identity === "object" && identity !== null
					? String(identity.profileId || "")
							.substring(0, 128)
							.toLowerCase()
					: "";
			const safeName =
				typeof identity === "object" && identity !== null
					? String(identity.name || "webplayer")
							.substring(0, 64)
							.toLowerCase()
					: String(identity || "webplayer")
							.substring(0, 64)
							.toLowerCase();
			const candidateKeys = [profileId, safeName].filter(Boolean);

			for (const key of candidateKeys) {
				const file = path.join(ACHIEVEMENTS_DIR, `${key}.json`);
				if (fs.existsSync(file)) {
					const data = JSON.parse(fs.readFileSync(file, "utf-8"));
					const snapshot = data?.snapshot ?? data;
					socket.emit("achievementDataLoaded", {
						success: true,
						snapshot,
						identity: data?.identity || { profileId, name: safeName },
					});
					return;
				}
			}

			socket.emit("achievementDataLoaded", {
				success: false,
				error: "Achievement data not found",
			});
		} catch (e) {
			console.error("Failed to load achievement data:", e);
			socket.emit("achievementDataLoaded", {
				success: false,
				error: e.message,
			});
		}
	});

	// ----------------------------------------------------------
	// Character Persistence
	// ----------------------------------------------------------

	socket.on("saveCharacter", (data) => {
		const identity = data?.identity ?? data?.name;
		const profileId =
			typeof identity === "object" && identity !== null
				? String(identity.profileId || "")
						.substring(0, 128)
						.toLowerCase()
				: "";
		const safeName =
			typeof identity === "object" && identity !== null
				? String(identity.name || "webplayer")
						.substring(0, 64)
						.toLowerCase()
				: String(identity || "webplayer")
						.substring(0, 64)
						.toLowerCase();
		const storageKey = profileId || safeName;
		const charData = data?.charData;
		try {
			const charFile = path.join(CHARS_DIR, `${storageKey}.json`);
			fs.writeFileSync(
				charFile,
				JSON.stringify(
					{ identity: { profileId, name: safeName }, charData },
					null,
					2,
				),
			);
			console.log(`Character ${safeName} saved under ${storageKey}.`);
			socket.emit("characterSaved", {
				success: true,
				key: storageKey,
				profileId,
				name: safeName,
			});
		} catch (e) {
			console.error("Failed to save character:", e);
			socket.emit("characterSaved", { success: false, error: e.message });
		}
	});

	socket.on("loadCharacter", (identity) => {
		try {
			const profileId =
				typeof identity === "object" && identity !== null
					? String(identity.profileId || "")
							.substring(0, 128)
							.toLowerCase()
					: "";
			const safeName =
				typeof identity === "object" && identity !== null
					? String(identity.name || "webplayer")
							.substring(0, 64)
							.toLowerCase()
					: String(identity || "webplayer")
							.substring(0, 64)
							.toLowerCase();
			const candidateKeys = [profileId, safeName].filter(Boolean);
			for (const key of candidateKeys) {
				const charFile = path.join(CHARS_DIR, `${key}.json`);
				if (fs.existsSync(charFile)) {
					const data = JSON.parse(fs.readFileSync(charFile, "utf-8"));
					socket.emit("characterLoaded", {
						success: true,
						charData: data?.charData ?? data,
						identity: data?.identity || { profileId, name: safeName },
					});
					return;
				}
			}
			socket.emit("characterLoaded", {
				success: false,
				error: "Character not found",
			});
		} catch (e) {
			console.error("Failed to load character:", e);
			socket.emit("characterLoaded", { success: false, error: e.message });
		}
	});

	// ----------------------------------------------------------
	// Emulator Save State Persistence
	// ----------------------------------------------------------

	socket.on("saveEmulatorState", (data) => {
		const identity = data?.identity ?? data?.name;
		const profileId =
			typeof identity === "object" && identity !== null
				? String(identity.profileId || "")
						.substring(0, 128)
						.toLowerCase()
				: "";
		const safeName =
			typeof identity === "object" && identity !== null
				? String(identity.name || "webplayer")
						.substring(0, 64)
						.toLowerCase()
				: String(identity || "webplayer")
						.substring(0, 64)
						.toLowerCase();
		const storageKey = profileId || safeName;
		const state = data?.state;
		try {
			const stateFile = path.join(EmuStates_DIR, `${storageKey}.json`);
			fs.writeFileSync(
				stateFile,
				JSON.stringify({ identity: { profileId, name: safeName }, state }),
			);
			console.log(`Emulator state for ${safeName} saved under ${storageKey}.`);
		} catch (e) {
			console.error("Failed to save emulator state:", e);
		}
	});

	socket.on("loadEmulatorState", (identity) => {
		try {
			const profileId =
				typeof identity === "object" && identity !== null
					? String(identity.profileId || "")
							.substring(0, 128)
							.toLowerCase()
					: "";
			const safeName =
				typeof identity === "object" && identity !== null
					? String(identity.name || "webplayer")
							.substring(0, 64)
							.toLowerCase()
					: String(identity || "webplayer")
							.substring(0, 64)
							.toLowerCase();
			const candidateKeys = [profileId, safeName].filter(Boolean);
			for (const key of candidateKeys) {
				const stateFile = path.join(EmuStates_DIR, `${key}.json`);
				if (fs.existsSync(stateFile)) {
					const data = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
					socket.emit("emulatorStateLoaded", {
						success: true,
						state: data?.state ?? data,
						identity: data?.identity || { profileId, name: safeName },
					});
					return;
				}
			}
			socket.emit("emulatorStateLoaded", {
				success: false,
				error: "State not found",
			});
		} catch (e) {
			console.error("Failed to load emulator state:", e);
			socket.emit("emulatorStateLoaded", { success: false, error: e.message });
		}
	});

	// ----------------------------------------------------------
	// Map Saving/Loading
	// ----------------------------------------------------------

	socket.on("saveMap", (data) => {
		const { mapId, mapData } = data;
		try {
			fs.writeFileSync(getMapPath(mapId), JSON.stringify(mapData));
			console.log(`Map ${mapId} saved to disk.`);
			socket.emit("mapSaved", { success: true, mapId });
		} catch (e) {
			console.error("Failed to save map:", e);
			socket.emit("mapSaved", { success: false, error: e.message });
		}
	});

	socket.on("loadMap", (mapId) => {
		try {
			const path = getMapPath(mapId);
			if (fs.existsSync(path)) {
				const data = JSON.parse(fs.readFileSync(path, "utf-8"));
				socket.emit("mapLoaded", { success: true, mapData: data });
			} else {
				socket.emit("mapLoaded", { success: false, error: "Map not found" });
			}
		} catch (e) {
			console.error("Failed to load map:", e);
			socket.emit("mapLoaded", { success: false, error: e.message });
		}
	});

	socket.on("listMaps", () => {
		try {
			const files = fs.readdirSync(MAPS_DIR);
			const maps = files.map((f) => f.replace("map_", "").replace(".json", ""));
			socket.emit("mapList", maps);
		} catch {
			socket.emit("mapList", []);
		}
	});

	// ----------------------------------------------------------
	// Asset Management
	// ----------------------------------------------------------

	socket.on("listAssets", (type) => {
		// type can be 'sprites', 'tilesets', 'audio', etc.
		const assetDir = path.join(__dirname, "../data", type || "");
		try {
			if (fs.existsSync(assetDir)) {
				const files = fs
					.readdirSync(assetDir, { recursive: true })
					.filter((f) => fs.statSync(path.join(assetDir, f)).isFile());
				socket.emit("assetList", { type, files });
			} else {
				socket.emit("assetList", { type, files: [] });
			}
		} catch (e) {
			console.error(`Failed to list assets for ${type}:`, e);
			socket.emit("assetList", { type, files: [] });
		}
	});

	// ----------------------------------------------------------
	// Tournament Orchestration
	// ----------------------------------------------------------

	// (tournaments Map moved to top-level scope)

	// ----------------------------------------------------------
	// Tournament Brackets (Enhanced)
	// ----------------------------------------------------------

	// Generate a full elimination bracket for N players
	function generateBracket(playerIds) {
		const numPlayers = playerIds.length;
		if (numPlayers < 2) return [];

		const bracketSize = 2 ** Math.ceil(Math.log2(numPlayers));
		const totalRounds = Math.ceil(Math.log2(numPlayers));
		const matches = [];

		// Round 0 matches
		for (let i = 0; i < bracketSize / 2; i++) {
			const p1 = i * 2 < numPlayers ? playerIds[i * 2] : null;
			const p2 = i * 2 + 1 < numPlayers ? playerIds[i * 2 + 1] : null;
			matches.push({
				matchId: `r0m${i}`,
				round: 0,
				index: i,
				p1,
				p2,
				winner: null,
				isBye: p1 === null || p2 === null,
			});
		}

		// Subsequent rounds (empty slots)
		for (let round = 1; round <= totalRounds; round++) {
			const count = bracketSize / 2 ** (round + 1);
			for (let i = 0; i < count; i++) {
				matches.push({
					matchId: `r${round}m${i}`,
					round,
					index: i,
					p1: null,
					p2: null,
					winner: null,
					isBye: false,
				});
			}
		}

		// Auto-advance byes
		for (const m of matches) {
			if (m.isBye) {
				m.winner = m.p1 ?? m.p2;
				// Propagate to next round
				const nextRound = m.round + 1;
				const nextIndex = Math.floor(m.index / 2);
				const nextMatch = matches.find(
					(nm) => nm.round === nextRound && nm.index === nextIndex,
				);
				if (nextMatch) {
					if (m.index % 2 === 0) nextMatch.p1 = m.winner;
					else nextMatch.p2 = m.winner;
				}
			}
		}

		return matches;
	}

	socket.on("createTournament", (options) => {
		const name = String(options?.name || "Tournament").substring(0, 64);
		const maxPlayers = Math.max(
			2,
			Math.min(32, parseInt(options?.maxPlayers) || 8),
		);
		const tournamentId = `t-${Math.random().toString(36).substring(2, 9)}`;

		const tournament = {
			id: tournamentId,
			name,
			maxPlayers,
			players: [],
			bracket: null,
			state: "WAITING", // WAITING -> RUNNING -> COMPLETE
			created: Date.now(),
		};

		tournaments.set(tournamentId, tournament);
		console.log(
			`Tournament created: ${tournamentId} (${name}, max ${maxPlayers} players)`,
		);
		socket.emit("tournamentCreated", {
			tournamentId,
			name,
			maxPlayers,
			state: tournament.state,
		});
	});

	socket.on("listTournaments", () => {
		const list = Array.from(tournaments.values())
			.filter((t) => t.state === "WAITING")
			.map((t) => ({
				id: t.id,
				name: t.name,
				playerCount: t.players.length,
				maxPlayers: t.maxPlayers,
				state: t.state,
			}));
		socket.emit("tournamentList", list);
	});

	// Enhanced joinTournament that supports full brackets
	socket.on("joinTournament", (tournamentId) => {
		if (!tournaments.has(tournamentId)) {
			tournaments.set(tournamentId, {
				id: tournamentId,
				players: [],
				bracket: null,
				state: "WAITING",
			});
		}

		const tournament = tournaments.get(tournamentId);
		if (!tournament.players.includes(socket.id)) {
			tournament.players.push(socket.id);
			console.log(`Player ${socket.id} joined tournament ${tournamentId}`);
		}

		// Notify all players in the tournament
		for (const pid of tournament.players) {
			io.to(pid).emit("tournamentUpdate", {
				tournamentId,
				players: tournament.players.map((p) => ({
					id: p,
					name: players.get(p)?.name || "Player",
					elo: players.get(p)?.elo || 1000,
				})),
				state: tournament.state,
			});
		}

		// If enough players, generate bracket and start
		const maxP = tournament.maxPlayers || 2;
		if (tournament.players.length >= maxP && tournament.state === "WAITING") {
			tournament.state = "RUNNING";
			tournament.bracket = generateBracket(tournament.players);

			// Send bracket to all players
			for (const pid of tournament.players) {
				io.to(pid).emit("tournamentBracket", {
					tournamentId,
					bracket: tournament.bracket,
					totalRounds: Math.ceil(Math.log2(tournament.players.length)),
				});
			}

			// Start first-round matches
			const firstRoundMatches = tournament.bracket.filter(
				(m) => m.round === 0 && !m.isBye,
			);
			for (const match of firstRoundMatches) {
				const seed = Math.floor(Math.random() * 1000000);
				io.to(match.p1).emit("gameStart", {
					seed,
					opponent: players.get(match.p2)?.name || "Opponent",
					isTournament: true,
					tournamentId,
					matchId: match.matchId,
				});
				io.to(match.p2).emit("gameStart", {
					seed,
					opponent: players.get(match.p1)?.name || "Opponent",
					isTournament: true,
					tournamentId,
					matchId: match.matchId,
				});
			}
		}
	});

	socket.on("tournamentMatchEnd", (data) => {
		const { tournamentId: _tournamentId, winnerId, loserId } = data;
		const winner = players.get(winnerId);
		const loser = players.get(loserId);

		if (winner && loser) {
			const newRatings = calculateNewRatings(winner.elo, loser.elo);

			console.log(
				`Match End: Winner ${winner.name} (${winner.elo} -> ${newRatings.winnerElo}) | Loser ${loser.name} (${loser.elo} -> ${newRatings.loserElo})`,
			);

			winner.elo = newRatings.winnerElo;
			loser.elo = newRatings.loserElo;

			// Update wins/losses
			winner.wins = (winner.wins ?? 0) + 1;
			loser.losses = (loser.losses ?? 0) + 1;
			winner.gamesPlayed = (winner.gamesPlayed ?? 0) + 1;
			loser.gamesPlayed = (loser.gamesPlayed ?? 0) + 1;

			// Persist to profiles
			if (profiles[winner.name]) {
				profiles[winner.name].elo = winner.elo;
				profiles[winner.name].wins = winner.wins;
				profiles[winner.name].gamesPlayed = winner.gamesPlayed;
			}
			if (profiles[loser.name]) {
				profiles[loser.name].elo = loser.elo;
				profiles[loser.name].losses = loser.losses;
				profiles[loser.name].gamesPlayed = loser.gamesPlayed;
			}

			io.to(winnerId).emit("eloUpdate", {
				elo: winner.elo,
				gain: newRatings.winnerElo - winner.elo,
			});
			io.to(loserId).emit("eloUpdate", {
				elo: loser.elo,
				gain: newRatings.loserElo - loser.elo,
			});
		}
	});

	// ----------------------------------------------------------
	// Disconnect / Cleanup
	// ----------------------------------------------------------

	socket.on("disconnecting", () => {
		for (const room of socket.rooms) {
			if (rooms.has(room)) {
				const r = rooms.get(room);
				r.players = r.players.filter((p) => p !== socket.id);
				if (r.players.length === 0) {
					rooms.delete(room);
					console.log("Room deleted:", room);
				} else {
					const playerName = players.get(socket.id)?.name || "Unknown";
					io.to(room).emit("chatMessage", {
						message: `${playerName} left the room`,
						name: "System",
						timestamp: Date.now(),
					});

					io.to(room).emit("roomUpdated", {
						playerData: r.players.reduce((acc, pid) => {
							const p = players.get(pid);
							acc[pid] = { name: p?.name || "Unknown", elo: p?.elo || 1000 };
							return acc;
						}, {}),
						spectatorCount: (r.spectators || []).length,
					});
				}
			}
		}
	});

	// ----------------------------------------------------------
	// Batched Message Handler
	// ----------------------------------------------------------
	socket.on("batch", (messages) => {
		if (!Array.isArray(messages)) return;
		for (const [event, data] of messages) {
			socket.emit(event, data); // Re-emit as individual events
		}
	});

	socket.on("disconnect", () => {
		players.delete(socket.id);
		lastMessageTimes.delete(socket.id);
		lastSeen.delete(socket.id);
		console.log("Player disconnected:", socket.id);
	});
});

// ============================================================
// Start Server
// ============================================================

httpServer.listen(PORT, HOST, () => {
	console.log(`bob's game Socket.io server running on ${HOST}:${PORT}`);
	console.log(`Allowed origin: ${ALLOWED_ORIGIN}`);
	console.log(`Health endpoint: /healthz | Version: ${SERVER_VERSION}`);
	console.log(
		`Leaderboard entries: marathon=${(leaderboards.marathon || []).length}, sprint=${(leaderboards.sprint || []).length}, ultra=${(leaderboards.ultra || []).length}`,
	);
});
