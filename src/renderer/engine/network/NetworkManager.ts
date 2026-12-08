/**
 * NetworkManager — WebSocket-based game networking using Socket.io.
 *
 * Ported from okgame C++ Engine/network/NetworkManager, adapted for web.
 * Handles room management, game state sync, chat, and scoring.
 */
import { io, type Socket } from 'socket.io-client';

export interface LobbyRoom {
    id: string;
    name: string;
    players: number;
    maxPlayers: number;
    hasPassword: boolean;
    gameMode: string;
    startLevel: number;
    isTournament: boolean;
    state: string;
}

export type EventCallback = (data: unknown) => void;

export class NetworkManager {
    private socket: Socket | null = null;
    private callbacks: Map<string, EventCallback[]> = new Map();
    private connected = false;
    private reconnecting = false;
    private serverURL = '';

    // Room state
    private currentRoomID: string | null = null;
    private rooms: LobbyRoom[] = [];

    constructor() {}

    // ============================================================
    // Connection
    // ============================================================

    // ============================================================
    // WebRTC Signaling Relay (PeerConnection ↔ Socket.io)
    // ============================================================

    /**
     * Send a WebRTC offer to a specific peer via the signaling server.
     * The server relays it to the target socket ID.
     */
    sendSignalOffer(toPeerID: string, offer: RTCSessionDescriptionInit): void {
        this.socket?.emit('webrtc_offer', { to: toPeerID, offer });
    }

    /**
     * Send a WebRTC answer to a specific peer via the signaling server.
     */
    sendSignalAnswer(toPeerID: string, answer: RTCSessionDescriptionInit): void {
        this.socket?.emit('webrtc_answer', { to: toPeerID, answer });
    }

    /**
     * Send an ICE candidate to a specific peer via the signaling server.
     */
    sendSignalCandidate(toPeerID: string, candidate: RTCIceCandidateInit): void {
        this.socket?.emit('webrtc_candidate', { to: toPeerID, candidate });
    }

    /**
     * Listen for WebRTC signaling events from the server.
     * Callbacks fire when a remote peer sends an offer/answer/candidate.
     */
    onSignal(handlers: {
        onOffer?: (fromPeerID: string, offer: RTCSessionDescriptionInit) => void;
        onAnswer?: (fromPeerID: string, answer: RTCSessionDescriptionInit) => void;
        onCandidate?: (fromPeerID: string, candidate: RTCIceCandidateInit) => void;
    }): void {
        if (handlers.onOffer) {
            this.socket?.on('webrtc_offer', (data: { from: string; offer: RTCSessionDescriptionInit }) => {
                handlers.onOffer!(data.from, data.offer);
            });
        }
        if (handlers.onAnswer) {
            this.socket?.on('webrtc_answer', (data: { from: string; answer: RTCSessionDescriptionInit }) => {
                handlers.onAnswer!(data.from, data.answer);
            });
        }
        if (handlers.onCandidate) {
            this.socket?.on('webrtc_candidate', (data: { from: string; candidate: RTCIceCandidateInit }) => {
                handlers.onCandidate!(data.from, data.candidate);
            });
        }
    }

    connect(url: string): void {
        this.serverURL = url;
        this.socket = io(url, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000,
        });

        this.socket.on('connect', () => {
            this.connected = true;
            this.reconnecting = false;
            this.emit('connected', { socketID: this.socket?.id });
        });

        this.socket.on('disconnect', () => {
            this.connected = false;
            this.emit('disconnected', {});
        });

        this.socket.on('reconnecting', () => {
            this.reconnecting = true;
            this.emit('reconnecting', {});
        });

        // Set up event handlers
        this.socket.on('roomList', (data: LobbyRoom[]) => {
            this.rooms = data;
            this.emit('room_list', data);
        });

        this.socket.on('joinedRoom', (data: { roomID: string }) => {
            this.currentRoomID = data.roomID;
            this.emit('room_joined', data);
        });

        this.socket.on('playerJoined', (data: unknown) => {
            this.emit('player_joined', data);
        });

        this.socket.on('playerLeft', (data: unknown) => {
            this.emit('player_left', data);
        });

        this.socket.on('game_state', (data: unknown) => {
            this.emit('game_state', data);
        });

        this.socket.on('chat', (data: { from: string; message: string }) => {
            this.emit('chat', data);
        });

        this.socket.on('player_joined', (data: unknown) => {
            this.emit('player_joined', data);
        });

        this.socket.on('player_left', (data: unknown) => {
            this.emit('player_left', data);
        });

        this.socket.on('game_start', (data: unknown) => {
            this.emit('game_start', data);
        });

        this.socket.on('game_end', (data: unknown) => {
            this.emit('game_end', data);
        });

        this.socket.on('error', (err: unknown) => {
            this.emit('error', err);
        });
    }

    disconnect(): void {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        this.connected = false;
        this.currentRoomID = null;
    }

    // ============================================================
    // Room Management
    // ============================================================

    listRooms(): void {
        this.socket?.emit('listRooms');
    }

    createRoom(name: string, options: {
        isPrivate?: boolean;
        password?: string;
        gameMode?: string;
        startLevel?: number;
    } = {}): void {
        this.socket?.emit('createRoom', {
            name,
            isPrivate: options.isPrivate ?? false,
            password: options.password ?? '',
            gameMode: options.gameMode ?? 'marathon',
            startLevel: options.startLevel ?? 1,
        });
    }

    joinRoom(roomID: string, password = '', spectator = false): void {
        this.socket?.emit('joinRoom', { id: roomID, password, spectator });
    }

    leaveRoom(): void {
        this.socket?.emit('leaveRoom');
        this.currentRoomID = null;
    }

    setReady(ready: boolean): void {
        this.socket?.emit('setReady', { ready });
    }

    // ============================================================
    // Game Actions
    // ============================================================

    sendFrame(stateJSON: string): void {
        this.socket?.emit('game_frame', { state: stateJSON });
    }

    sendChat(message: string): void {
        this.socket?.emit('chat', { message });
    }

    reportScore(mode: string, score: number, lines: number, time: number): void {
        this.socket?.emit('reportScore', { mode, score, lines, time });
    }

    // ============================================================
    // Event System
    // ============================================================

    on(event: string, callback: EventCallback): void {
        if (!this.callbacks.has(event)) {
            this.callbacks.set(event, []);
        }
        this.callbacks.get(event)!.push(callback);
    }

    off(event: string, callback: EventCallback): void {
        const cbs = this.callbacks.get(event);
        if (cbs) {
            const idx = cbs.indexOf(callback);
            if (idx >= 0) cbs.splice(idx, 1);
        }
    }

    private emit(event: string, data: unknown): void {
        const cbs = this.callbacks.get(event);
        if (cbs) {
            for (const cb of cbs) cb(data);
        }
    }

    // ============================================================
    // Status
    // ============================================================

    isConnected(): boolean { return this.connected; }
    isReconnecting(): boolean { return this.reconnecting; }
    getCurrentRoomID(): string | null { return this.currentRoomID; }
    getRooms(): LobbyRoom[] { return this.rooms; }
    getServerURL(): string { return this.serverURL; }
    getSocketID(): string | undefined { return this.socket?.id; }
}
