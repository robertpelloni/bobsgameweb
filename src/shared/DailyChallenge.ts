/**
 * DailyChallenge — deterministic date-based puzzle seed + leaderboard helpers.
 *
 * WHY: A "Daily Challenge" gives every player the SAME seeded puzzle each day (seeded
 * piece sequence), so scores land on an even, rotating competitive field. The seed is a
 * pure function of the date string, so every client derives an identical seed with NO
 * server round-trip; the server only stores/serves the `daily:YYYY-MM-DD` leaderboard.
 *
 * The seed uses an FNV-1a hash (well-distributed 32-bit) so consecutive days don't give
 * correlated piece sequences. Keep this hash STABLE — changing it would desync today's
 * puzzle from scores already on the board.
 */

/** Today's date as a stable `YYYY-MM-DD` key (UTC, so all regions share one board). */
export function todayDateStr(): string {
	return new Date().toISOString().slice(0, 10);
}

/**
 * Deterministic 32-bit seed for a given date. Same date -> same seed everywhere.
 * Accepts an explicit `YYYY-MM-DD` (for replaying/testing past days) or defaults to today.
 */
export function dailySeed(dateStr: string = todayDateStr()): number {
	let h = 0x811c9dc5; // FNV-1a offset basis
	for (let i = 0; i < dateStr.length; i++) {
		h ^= dateStr.charCodeAt(i);
		h = Math.imul(h, 0x01000193); // FNV-1a prime
	}
	return h >>> 0; // force unsigned 32-bit
}

/**
 * YYYY-MM-DD for `daysBack` days before today (0 = today, 1 = yesterday, ...). Powers the
 * daily-history browser so players can review past days' boards. Uses UTC to match todayDateStr.
 */
export function dateStrForDaysBack(daysBack: number): string {
	const d = new Date();
	d.setUTCDate(d.getUTCDate() - daysBack);
	return d.toISOString().slice(0, 10);
}

/** Human-readable label for the challenge card, e.g. "Daily Challenge — Dec 8". */
export function dailyLabel(dateStr: string = todayDateStr()): string {
	const [, m, d] = dateStr.split("-");
	const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
		"Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
	return `Daily Challenge — ${months[parseInt(m, 10) - 1]} ${parseInt(d, 10)}`;
}

/** Shape of one daily-leaderboard entry (mirrors the server's `daily:YYYY-MM-DD` rows). */
export interface DailyEntry {
	name: string;
	score: number;
	lines: number;
	timestamp: number;
}

// ── Server API helpers (the daily board is persisted server-side in `daily:YYYY-MM-DD`) ──
// WHY: the seed above is computed client-side (no round-trip), but the leaderboard must be
// shared across players, so it lives on the game server and is fetched/submitted over HTTP.
import { SERVER_URL } from './Config';

/**
 * Fetch today's (or a given date's) Daily Challenge leaderboard. Returns [] on any network
 * failure so the UI degrades to an empty board rather than throwing mid-render.
 */
export async function fetchDailyLeaderboard(dateStr: string = todayDateStr()): Promise<DailyEntry[]> {
	try {
		const res = await fetch(`${SERVER_URL}/daily/highscores?date=${encodeURIComponent(dateStr)}`);
		const data = await res.json();
		return (data.entries ?? []) as DailyEntry[];
	} catch {
		return [];
	}
}

/**
 * Submit a Daily Challenge score. Returns the 1-based rank on the board (0 on failure).
 * Fire-and-forget friendly: callers may ignore the result and just log it.
 */
export async function submitDailyScore(
	name: string, score: number, lines: number, dateStr: string = todayDateStr(),
): Promise<number> {
	try {
		const res = await fetch(`${SERVER_URL}/daily/highscores`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name, score, lines, date: dateStr }),
		});
		const data = await res.json();
		return data.rank ?? 0;
	} catch {
		return 0;
	}
}

// ── Personal daily stats (streak + personal best), persisted client-side ──
// WHY: streaks/PB are per-player motivation, not shared state, so localStorage is the right
// home (no server round-trip, works offline). Guarded for non-browser contexts so the pure
// seed helpers above stay usable in tests/tools. Key holds { "YYYY-MM-DD": bestScore }.

const DAILY_PLAYS_KEY = 'bobsgame_daily_plays';

function loadDailyPlays(): Record<string, number> {
	if (typeof localStorage === 'undefined') return {};
	try {
		return JSON.parse(localStorage.getItem(DAILY_PLAYS_KEY) ?? '{}') as Record<string, number>;
	} catch {
		return {}; // corrupted store should never break the game
	}
}

/** Record a Daily Challenge play for `dateStr`, keeping the player's best score for that day. */
export function recordDailyPlay(dateStr: string, score: number): void {
	if (typeof localStorage === 'undefined') return;
	try {
		const plays = loadDailyPlays();
		plays[dateStr] = Math.max(plays[dateStr] ?? 0, score);
		localStorage.setItem(DAILY_PLAYS_KEY, JSON.stringify(plays));
	} catch {
		/* storage full/unavailable — stats are best-effort */
	}
}

/**
 * Consecutive-day streak ending today (or yesterday, if today isn't played yet — the streak
 * is still "alive" until midnight). Returns 0 if neither today nor yesterday was played.
 */
export function getDailyStreak(): number {
	const plays = loadDailyPlays();
	const playedToday = !!plays[todayDateStr()];
	const playedYesterday = !!plays[dateStrForDaysBack(1)];
	if (!playedToday && !playedYesterday) return 0;
	let offset = playedToday ? 0 : 1; // anchor at the most recent played day
	let streak = 0;
	while (plays[dateStrForDaysBack(offset)]) {
		streak += 1;
		offset += 1;
	}
	return streak;
}

/** Number of distinct days the player has completed a Daily Challenge. */
export function getDailyDaysPlayed(): number {
	return Object.keys(loadDailyPlays()).length;
}

/** Personal best across all Daily Challenge days played (0 if none). */
export function getDailyPersonalBest(): number {
	const plays = loadDailyPlays();
	return Object.values(plays).reduce((max, s) => (s > max ? s : max), 0);
}
