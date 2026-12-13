/**
 * Native Bridge Protocol contract tests.
 *
 * Locks the event catalog and Engine.IO/Socket.IO frame codec that the
 * C++ BQt native client (`OmniBobGameProtocol.h`) implements against.
 *
 * Run with: npx tsx src/__tests__/native-bridge-protocol.test.ts
 */

import {
	CLIENT_EVENTS,
	SERVER_EVENTS,
	ENGINE_PACKET,
	SOCKET_PACKET,
	encodeEventFrame,
	decodeEventFrame,
} from '../shared/NativeBridgeProtocol';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
	if (condition) {
		passed++;
		console.log(`  ok ${message}`);
	} else {
		failed++;
		console.error(`  FAIL ${message}`);
	}
}

function assertEqual(actual: unknown, expected: unknown, message: string): void {
	if (JSON.stringify(actual) === JSON.stringify(expected)) {
		passed++;
		console.log(`  ok ${message}`);
	} else {
		failed++;
		console.error(
			`  FAIL ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
		);
	}
}

// ============================================================
// Event catalog shape
// ============================================================

console.log('\nNative Bridge event catalog');

{
	assert(CLIENT_EVENTS.length > 0, 'CLIENT_EVENTS non-empty');
	assert(SERVER_EVENTS.length > 0, 'SERVER_EVENTS non-empty');
	assert(
		new Set(CLIENT_EVENTS).size === CLIENT_EVENTS.length,
		'CLIENT_EVENTS has no duplicates',
	);
	assert(
		new Set(SERVER_EVENTS).size === SERVER_EVENTS.length,
		'SERVER_EVENTS has no duplicates',
	);
	for (const e of CLIENT_EVENTS) {
		assert(typeof e === 'string' && e.length > 0, `client event name valid: ${e}`);
	}
	for (const e of SERVER_EVENTS) {
		assert(typeof e === 'string' && e.length > 0, `server event name valid: ${e}`);
	}
}

// Core lobby / identity events must exist (bridge join path).
{
	const requiredClient: readonly string[] = [
		'setName',
		'listRooms',
		'createRoom',
		'joinRoom',
		'chatMessage',
		'frame',
		'garbage',
		'reportScore',
	];
	for (const e of requiredClient) {
		assert(
			CLIENT_EVENTS.includes(e as (typeof CLIENT_EVENTS)[number]),
			`CLIENT_EVENTS includes ${e}`,
		);
	}
	const requiredServer: readonly string[] = [
		'profile',
		'roomList',
		'roomCreated',
		'joinedRoom',
		'roomUpdated',
		'gameStart',
		'chatMessage',
		'opponentFrame',
		'garbage',
		'error',
	];
	for (const e of requiredServer) {
		assert(
			SERVER_EVENTS.includes(e as (typeof SERVER_EVENTS)[number]),
			`SERVER_EVENTS includes ${e}`,
		);
	}
}

// ============================================================
// Engine.IO / Socket.IO frame codec
// ============================================================

console.log('\nEngine.IO / Socket.IO frame codec');

{
	assertEqual(ENGINE_PACKET.PING, '2', 'ENGINE_PACKET.PING is 2');
	assertEqual(ENGINE_PACKET.PONG, '3', 'ENGINE_PACKET.PONG is 3');
	assertEqual(ENGINE_PACKET.MESSAGE, '4', 'ENGINE_PACKET.MESSAGE is 4');
	assertEqual(SOCKET_PACKET.EVENT, '2', 'SOCKET_PACKET.EVENT is 2');
	assertEqual(SOCKET_PACKET.CONNECT, '0', 'SOCKET_PACKET.CONNECT is 0');
}

{
	const frame = encodeEventFrame('setName', 'Ada');
	assertEqual(frame, '42["setName","Ada"]', 'encode setName frame');
	const back = decodeEventFrame(frame);
	assert(back !== null, 'decode setName frame');
	assertEqual(back?.event, 'setName', 'decoded event name');
	assertEqual(back?.data, 'Ada', 'decoded event data');
}

{
	const frame = encodeEventFrame('createRoom', { name: 'R1', gameMode: 'sprint' });
	assertEqual(
		frame,
		'42["createRoom",{"name":"R1","gameMode":"sprint"}]',
		'encode createRoom object frame',
	);
	const back = decodeEventFrame(frame);
	assertEqual(back?.event, 'createRoom', 'decoded createRoom name');
	assertEqual(
		back?.data,
		{ name: 'R1', gameMode: 'sprint' },
		'decoded createRoom data',
	);
}

{
	const frame = encodeEventFrame('listRooms', undefined);
	// JSON.stringify([event, undefined]) drops the second slot → ["listRooms"]
	assert(frame === '42["listRooms"]' || frame === '42["listRooms",null]', 'encode listRooms frame');
	const back = decodeEventFrame(frame);
	assertEqual(back?.event, 'listRooms', 'decoded listRooms name');
}

{
	assertEqual(decodeEventFrame('2'), null, 'ping frame is not an event');
	assertEqual(decodeEventFrame('3'), null, 'pong frame is not an event');
	assertEqual(decodeEventFrame('40'), null, 'connect frame is not an event');
	assertEqual(decodeEventFrame('42not-json'), null, 'malformed frame → null');
	assertEqual(decodeEventFrame('42[]'), null, 'empty array → null');
	assertEqual(decodeEventFrame('42[1,2]'), null, 'non-string event name → null');
}

{
	const roundtrip = encodeEventFrame('frame', { grid: [1, 2, 3], level: 4 });
	const back = decodeEventFrame(roundtrip);
	assertEqual(back?.event, 'frame', 'roundtrip frame event');
	assertEqual(back?.data, { grid: [1, 2, 3], level: 4 }, 'roundtrip frame data');
}

// ============================================================
// Summary
// ============================================================

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
	process.exitCode = 1;
}
