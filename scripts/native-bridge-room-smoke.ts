/**
 * Live two-client room smoke for the BQt native bridge.
 *
 * Two raw Engine.IO/Socket.IO clients (NOT socket.io-client) join one room
 * and exchange a frame + garbage — the multiplayer path a native BQt
 * client needs for MMO lobbies.
 *
 * Run: npx tsx scripts/native-bridge-room-smoke.ts
 * Env: BRIDGE_URL (default wss://ws.bobsgame.com), BRIDGE_ROOM (default BqtBridgeSmoke)
 *
 * Sequence:
 *   A: setName A -> createRoom -> roomCreated (id)
 *   B: setName B -> joinRoom id -> joinedRoom
 *   A: sendFrame {x:1}  ->  B: opponentFrame
 *   A: sendGarbage 3    ->  B: garbage
 *   both disconnect.
 *
 * Creates one short-lived public room on the live server and removes itself
 * on disconnect. Read-write on lobby state but scoped to one smoke room.
 */

import WebSocket from 'ws';
import { encodeEventFrame, decodeEventFrame } from '../src/shared/NativeBridgeProtocol';

const BASE =
	process.env.BRIDGE_URL ??
	'wss://ws.bobsgame.com/socket.io/?EIO=4&transport=websocket';
const ROOM_NAME = process.env.BRIDGE_ROOM ?? `BqtBridgeSmoke`;
const timeoutMs = Number(process.env.BRIDGE_TIMEOUT_MS ?? 20000);

type Step = { name: string; done: boolean; detail?: string };
const steps: Step[] = [];
function mark(name: string, done: boolean, detail?: string) {
	steps.push({ name, done, detail });
	console.log(`  ${done ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(msg: string): never {
	console.error(`ROOM SMOKE FAIL: ${msg}`);
	console.error(
		`steps: ${steps.map((s) => `${s.done ? 'ok' : 'FAIL'}:${s.name}`).join(', ')}`,
	);
	process.exit(1);
}

type Client = {
	name: string;
	ws: WebSocket;
	sid: string;
	ready: boolean;
	roomId: string;
	gotOpponentFrame: boolean;
	gotGarbage: boolean;
	gotJoined: boolean;
	gotRoomCreated: boolean;
};

function makeClient(label: string): Client {
	return {
		name: label,
		ws: new WebSocket(BASE, { headers: { origin: 'https://bobsgame.com' } }),
		sid: '',
		ready: false,
		roomId: '',
		gotOpponentFrame: false,
		gotGarbage: false,
		gotJoined: false,
		gotRoomCreated: false,
	};
}

function send(c: Client, event: string, data: unknown) {
	// encodeEventFrame handles undefined by dropping the arg.
	c.ws.send(encodeEventFrame(event, data as never));
}

function handshake(c: Client, onReady: () => void) {
	c.ws.on('error', (err) => fail(`${c.name} ws error: ${err.message}`));
	c.ws.on('message', (raw) => {
		const frame = raw.toString();
		if (frame.startsWith('0{')) {
			try {
				c.sid = String(JSON.parse(frame.slice(1)).sid ?? '');
			} catch {
				/* ignore */
			}
			c.ws.send('40');
			return;
		}
		if (frame.startsWith('40')) {
			c.ready = true;
			mark(`${c.name} connected`, true, `sid=${c.sid.slice(0, 8)}…`);
			onReady();
			return;
		}
		if (frame === '2') {
			c.ws.send('3');
			return;
		}
		const ev = decodeEventFrame(frame);
		if (!ev) return;

		if (ev.event === 'roomCreated') {
			const data = ev.data as { id?: string; name?: string };
			c.roomId = String(data?.id ?? '');
			c.gotRoomCreated = true;
			mark(`${c.name} roomCreated`, true, `id=${c.roomId} name=${data?.name ?? '?'}`);
			return;
		}
		if (ev.event === 'joinedRoom') {
			const data = ev.data as { id?: string };
			c.roomId = String(data?.id ?? '');
			c.gotJoined = true;
			mark(`${c.name} joinedRoom`, true, `id=${c.roomId}`);
			return;
		}
		if (ev.event === 'roomUpdated') {
			mark(`${c.name} roomUpdated`, true);
			return;
		}
		if (ev.event === 'chatMessage') {
			const data = ev.data as { message?: string; name?: string };
			mark(`${c.name} chatMessage`, true, `${data?.name ?? '?'}: ${data?.message ?? ''}`);
			return;
		}
		if (ev.event === 'gameStart') {
			mark(`${c.name} gameStart`, true);
			return;
		}
		if (ev.event === 'opponentFrame') {
			const data = ev.data as { state?: unknown };
			c.gotOpponentFrame = true;
			mark(`${c.name} opponentFrame`, true, JSON.stringify(data?.state ?? data).slice(0, 60));
			return;
		}
		if (ev.event === 'garbage') {
			c.gotGarbage = true;
			mark(`${c.name} garbage`, true, JSON.stringify(ev.data));
			return;
		}
		if (ev.event === 'profile') {
			const data = ev.data as { name?: string };
			mark(`${c.name} profile`, true, data?.name ?? '?');
			return;
		}
		if (ev.event === 'error') {
			mark(`${c.name} error`, false, JSON.stringify(ev.data).slice(0, 120));
			return;
		}
	});
}

console.log(`native-bridge ROOM smoke -> ${BASE} room="${ROOM_NAME}"`);

const timer = setTimeout(() => {
	fail(
		`timed out after ${timeoutMs}ms — A(frame=${A.gotOpponentFrame},garbage=${A.gotGarbage}) B(frame=${B.gotOpponentFrame},garbage=${B.gotGarbage},joined=${B.gotJoined})`,
	);
}, timeoutMs);

const A = makeClient('A');
const B = makeClient('B');

let aReady = false;
let bReady = false;
let createSent = false;
let joinSent = false;
let exchangeSent = false;

function maybeCreate() {
	if (aReady && bReady && !createSent && !A.gotRoomCreated) { createSent = true;
		// Both connected: A creates the room.
		send(A, 'createRoom', {
			name: ROOM_NAME,
			isPrivate: false,
			gameMode: 'marathon',
			startLevel: 1,
		});
	}
}

function maybeJoin() {
	if (A.roomId && !joinSent && !B.gotJoined) { joinSent = true;
		send(B, 'joinRoom', { id: A.roomId });
	}
}

function maybeExchange() {
	if (B.gotJoined && A.gotRoomCreated && !exchangeSent) { exchangeSent = true;
		// Give the join broadcast a moment, then exchange.
		setTimeout(() => {
			send(A, 'frame', { x: 1, y: 2, level: 3, source: 'BqtBridgeSmoke' });
			send(A, 'garbage', 3);
		}, 200);
	}
}

function maybeFinish() {
	if (B.gotOpponentFrame && B.gotGarbage) {
		clearTimeout(timer);
		setTimeout(() => {
			A.ws.send('1');
			B.ws.send('1');
			A.ws.close();
			B.ws.close();
			console.log('\nROOM SMOKE PASS');
			console.log(
				`steps: ${steps.map((s) => `${s.done ? 'ok' : 'FAIL'}:${s.name}`).join(', ')}`,
			);
			process.exit(0);
		}, 200);
	}
}

handshake(A, () => {
	aReady = true;
	send(A, 'setName', 'BqtHost');
	maybeCreate();
	// createRoom reply is async; poll a couple times via the event handlers.
	const iv = setInterval(() => {
		maybeJoin();
		maybeExchange();
		maybeFinish();
		if (B.gotOpponentFrame && B.gotGarbage) clearInterval(iv);
	}, 150);
});
handshake(B, () => {
	bReady = true;
	send(B, 'setName', 'BqtGuest');
	maybeCreate();
});
