/**
 * Native Bridge Protocol — wire contract between bobsgameweb multiplayer
 * (Socket.IO on wss://ws.bobsgame.com) and native BQt / C++ / Go desktop
 * clients in `submodules/bobui`.
 *
 * This module is the single source of truth for event names and payload
 * shapes. The C++ codec (`OmniBobGameProtocol.h`) and any Go client must
 * stay in lockstep with these lists. `native-bridge-protocol.test.ts`
 * locks the contract.
 *
 * Wire framing (Engine.IO v4 over WebSocket + Socket.IO v5):
 *   message packet   = "4" + socket.io packet
 *   event (no ack)   = "42" + JSON array  e.g. 42["setName","Ada"]
 *   event (with ack) = "42" + ackId + JSON array
 *   ping / pong      = "2" / "3"
 *   connect          = "40" (+ optional namespace + auth)
 */

/** Client → server commands the native bridge must be able to send. */
export const CLIENT_EVENTS = [
	'setName',
	'listRooms',
	'createRoom',
	'joinRoom',
	'chatMessage',
	'chat',
	'frame',
	'game_frame',
	'garbage',
	'reportScore',
	'getLeaderboard',
	'editorAction',
	'joinMap',
	'playerMove',
	'playerAction',
	'webrtc_offer',
	'webrtc_answer',
	'webrtc_candidate',
	'createTournament',
	'listTournaments',
	'joinTournament',
	'tournamentMatchEnd',
	'batch',
] as const;

/** Server → client events the native bridge must be able to receive. */
export const SERVER_EVENTS = [
	'profile',
	'roomList',
	'roomCreated',
	'joinedRoom',
	'roomUpdated',
	'gameStart',
	'chatMessage',
	'chat',
	'opponentFrame',
	'game_state',
	'garbage',
	'leaderboard',
	'error',
	'webrtc_offer',
	'webrtc_answer',
	'webrtc_candidate',
	'tournamentList',
	'tournamentJoined',
	'tournamentMatchStart',
	'tournamentMatchResult',
	'opponentMove',
	'opponentAction',
] as const;

export type ClientEvent = (typeof CLIENT_EVENTS)[number];
export type ServerEvent = (typeof SERVER_EVENTS)[number];

/** Minimum payload contracts for the lobby / identity slice of the bridge. */
export interface SetNamePayload {
	/** Display name, server truncates to 32 chars. */
	name: string;
}

export interface CreateRoomPayload {
	name?: string;
	isPrivate?: boolean;
	password?: string;
	isTournament?: boolean;
	gameMode?: string;
	startLevel?: number;
}

export interface JoinRoomPayload {
	id: string;
	password?: string;
	spectator?: boolean;
}

export interface RoomInfo {
	id: string;
	name: string;
	players: number;
	maxPlayers: number;
	hasPassword?: boolean;
	gameMode?: string;
	startLevel?: number;
	isTournament?: boolean;
	state?: string;
}

export interface ChatMessagePayload {
	channel?: 'global' | 'room' | 'private';
	message: string;
	name?: string;
	to?: string;
	timestamp?: number;
}

export interface FramePayload {
	/** Opaque game-state snapshot broadcast to opponents in the room. */
	[key: string]: unknown;
}

export interface ReportScorePayload {
	mode: string;
	name: string;
	score: number;
	lines?: number;
	time?: number;
	replay?: string;
}

/** Engine.IO packet type codes (v4). */
export const ENGINE_PACKET = {
	OPEN: '0',
	CLOSE: '1',
	PING: '2',
	PONG: '3',
	MESSAGE: '4',
	UPGRADE: '5',
	NOOP: '6',
} as const;

/** Socket.IO packet type digits (appended after the Engine.IO MESSAGE code). */
export const SOCKET_PACKET = {
	CONNECT: '0',
	DISCONNECT: '1',
	EVENT: '2',
	ACK: '3',
	CONNECT_ERROR: '4',
	BINARY_EVENT: '5',
	BINARY_ACK: '6',
} as const;

/**
 * Encode a Socket.IO event frame (what a native client sends on the wire).
 * Returns the full Engine.IO MESSAGE payload, e.g. `42["setName","Ada"]`.
 */
export function encodeEventFrame(event: string, data: unknown): string {
	const payload = JSON.stringify([event, data]);
	return `${ENGINE_PACKET.MESSAGE}${SOCKET_PACKET.EVENT}${payload}`;
}

/** Decode an Engine.IO MESSAGE frame that carries a Socket.IO EVENT. */
export function decodeEventFrame(
	frame: string,
): { event: string; data: unknown } | null {
	if (!frame.startsWith(ENGINE_PACKET.MESSAGE + SOCKET_PACKET.EVENT)) {
		return null;
	}
	const body = frame.slice(2);
	let parsed: unknown;
	try {
		parsed = JSON.parse(body);
	} catch {
		return null;
	}
	if (!Array.isArray(parsed) || parsed.length < 1 || typeof parsed[0] !== 'string') {
		return null;
	}
	return { event: parsed[0], data: parsed.length > 1 ? parsed[1] : undefined };
}
