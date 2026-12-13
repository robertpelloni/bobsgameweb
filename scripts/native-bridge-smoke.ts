/**
 * Live protocol smoke for the BQt native bridge.
 *
 * Speaks raw Engine.IO v4 / Socket.IO v5 frames (the exact format
 * NativeBridgeProtocol.ts and OmniBobGameProtocol.h implement) against
 * the live server — NOT via socket.io-client. This proves the native
 * bridge wire contract works on the real Socket.IO endpoint.
 *
 * Run: npx tsx scripts/native-bridge-smoke.ts
 * Env: BRIDGE_URL (default wss://ws.bobsgame.com), BRIDGE_NAME (default BqtSmoke)
 *
 * Exercises: engine.io OPEN -> Socket.IO CONNECT -> setName -> profile echo
 *            -> listRooms -> roomList -> chat -> disconnect. Read-only on
 *            lobby state (does not create/join rooms or report scores).
 */

import WebSocket from 'ws';
import {
	encodeEventFrame,
	decodeEventFrame,
} from '../src/shared/NativeBridgeProtocol';

const URL =
	process.env.BRIDGE_URL ??
	'wss://ws.bobsgame.com/socket.io/?EIO=4&transport=websocket';
const NAME = process.env.BRIDGE_NAME ?? 'BqtSmoke';

const timeoutMs = Number(process.env.BRIDGE_TIMEOUT_MS ?? 15000);

type Step = { name: string; done: boolean; detail?: string };
const steps: Step[] = [];
function mark(name: string, done: boolean, detail?: string) {
	steps.push({ name, done, detail });
	const tag = done ? 'ok' : 'FAIL';
	console.log(`  ${tag} ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(msg: string): never {
	console.error(`SMOKE FAIL: ${msg}`);
	console.error(
		`steps: ${steps.map((s) => `${s.done ? 'ok' : 'FAIL'}:${s.name}`).join(', ')}`,
	);
	process.exit(1);
}

console.log(`native-bridge smoke -> ${URL} as "${NAME}"`);

const ws = new WebSocket(URL, {
	headers: { origin: 'https://bobsgame.com' },
});

let opened = false;
let connected = false;
let gotProfile = false;
let gotRooms = false;
let sid = '';

const timer = setTimeout(() => {
	fail(`timed out after ${timeoutMs}ms (opened=${opened} connected=${connected} profile=${gotProfile} rooms=${gotRooms})`);
}, timeoutMs);

ws.on('error', (err) => {
	fail(`websocket error: ${err.message}`);
});

ws.on('close', (code) => {
	if (gotProfile && gotRooms) {
		clearTimeout(timer);
		console.log(`\nSMOKE PASS (close ${code})`);
		console.log(
			`steps: ${steps.map((s) => `${s.done ? 'ok' : 'FAIL'}:${s.name}`).join(', ')}`,
		);
		process.exit(0);
	}
});

ws.on('open', () => {
	opened = true;
	mark('websocket open', true);
	// Engine.IO: wait for server OPEN "0{...}" before sending CONNECT.
});

ws.on('message', (raw) => {
	const frame = raw.toString();

	// Engine.IO OPEN
	if (frame.startsWith('0{')) {
		try {
			const info = JSON.parse(frame.slice(1));
			sid = String(info.sid ?? '');
			mark('engine.io OPEN', true, `sid=${sid} pingInterval=${info.pingInterval}`);
		} catch {
			mark('engine.io OPEN', false, frame.slice(0, 80));
			fail('unparseable OPEN packet');
		}
		// Socket.IO namespace CONNECT
		ws.send('40');  // Socket.IO CONNECT (not an EVENT frame)


		return;
	}

	// Socket.IO CONNECT ack "40" or "40{...}"
	if (frame.startsWith('40')) {
		connected = true;
		mark('socket.io CONNECT', true, frame.slice(0, 60));
		ws.send(encodeEventFrame('setName', NAME));
		return;
	}

	// Engine.IO PING -> PONG
	if (frame === '2') {
		ws.send('3');
		return;
	}

	// Socket.IO EVENT
	const ev = decodeEventFrame(frame);
	if (ev) {
		if (ev.event === 'profile') {
			gotProfile = true;
			const data = ev.data as { name?: string } | undefined;
			mark('profile received', true, `name=${data?.name ?? '?'}`);
			ws.send(encodeEventFrame('listRooms', undefined));
			return;
		}
		if (ev.event === 'roomList') {
			gotRooms = true;
			const rooms = Array.isArray(ev.data) ? (ev.data as unknown[]).length : -1;
			mark('roomList received', true, `${rooms} room(s)`);
			// Send one room chat (no room joined -> goes to global on some
			// servers; here we only prove the frame is accepted).
			ws.send(
				encodeEventFrame('chatMessage', {
					channel: 'global',
					message: 'BQt native bridge smoke',
				}),
			);
			// Graceful disconnect after a beat so the chat frame flushes.
			setTimeout(() => {
				ws.send('1'); // engine.io CLOSE
				ws.close();
			}, 250);
			return;
		}
		if (ev.event === 'error') {
			mark('server error event', false, JSON.stringify(ev.data).slice(0, 120));
			// Not fatal for smoke unless we never got profile/rooms.
			return;
		}
		if (ev.event === 'chatMessage') {
			mark('chatMessage echoed', true);
			return;
		}
	}
});
