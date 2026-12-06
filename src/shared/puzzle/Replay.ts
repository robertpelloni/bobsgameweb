export interface ReplayFrame {
    tick: number;
    inputs: number; // Bitmask of inputs
}

export interface ReplayData {
    version: string;
    gameTypeUUID: string;
    seed: number;
    frames: ReplayFrame[];
    playerName: string;
    score: number;
    lines: number;
    time: number;
}

export class ReplayRecorder {
    private frames: ReplayFrame[] = [];
    private lastMask: number = 0;

    public recordFrame(tick: number, inputMask: number): void {
        if (inputMask !== this.lastMask) {
            this.frames.push({ tick, inputs: inputMask });
            this.lastMask = inputMask;
        }
    }

    public getFrames(): ReplayFrame[] {
        return this.frames;
    }

    public exportJSON(meta: Partial<ReplayData>): string {
        const data: ReplayData = {
            version: '3.0.4',
            gameTypeUUID: meta.gameTypeUUID || '',
            seed: meta.seed || 0,
            frames: this.frames,
            playerName: meta.playerName || 'Unknown',
            score: meta.score || 0,
            lines: meta.lines || 0,
            time: meta.time || 0
        };
        return JSON.stringify(data);
    }
}

export class ReplayPlayer {
    private frames: ReplayFrame[] = [];
    private currentIndex: number = 0;
    private currentMask: number = 0;

    public loadJSON(json: string): ReplayData | null {
        try {
            const data: ReplayData = JSON.parse(json);
            this.frames = data.frames || [];
            this.currentIndex = 0;
            this.currentMask = 0;
            return data;
        } catch (e) {
            console.error("Failed to parse replay data", e);
            return null;
        }
    }

    public getInputMaskForTick(tick: number): number {
        // If the next frame's tick has been reached, update the current mask
        while (this.currentIndex < this.frames.length && this.frames[this.currentIndex].tick <= tick) {
            this.currentMask = this.frames[this.currentIndex].inputs;
            this.currentIndex++;
        }
        return this.currentMask;
    }
}


// ============================================================
// IDEAS.md #9 — Frame-Accurate Replay Scrubber & Ghost Race Mode
// ============================================================

/**
 * ReplayScrubber — frame-accurate timeline scrubbing for replay playback.
 *
 * WHY: Raw replay playback is linear-only. A scrubber lets players jump to
 * any tick, rewind, or step frame-by-frame — critical for learning advanced
 * techniques (T-Spin setups, Finesse optimization) from shared replays.
 *
 * ARCHITECTURE: Wraps a ReplayData object and tracks a playhead tick.
 * All queries are O(1) for the forward case (playing) and O(n) for
 * arbitrary seeks (acceptable since seeks are user-initiated).
 */
export class ReplayScrubber {
    private data: ReplayData | null = null;
    private playheadTick = 0;
    private isPlaying = false;

    /** Callback when playhead moves (for UI timeline updates). */
    onTickChange: ((tick: number, totalTicks: number) => void) | null = null;

    /** Load replay data for scrubbing. */
    load(data: ReplayData): void {
        this.data = data;
        this.playheadTick = 0;
        this.isPlaying = false;
    }

    /** Get total ticks in the replay. */
    getTotalTicks(): number {
        if (!this.data || this.data.frames.length === 0) return 0;
        return this.data.frames[this.data.frames.length - 1].tick;
    }

    /** Get current playhead position. */
    getCurrentTick(): number {
        return this.playheadTick;
    }

    /** Get progress as 0..1 (for timeline UI). */
    getProgress(): number {
        const total = this.getTotalTicks();
        return total > 0 ? this.playheadTick / total : 0;
    }

    /** Seek to an arbitrary tick (clamped to [0, totalTicks]). */
    seek(tick: number): void {
        const total = this.getTotalTicks();
        this.playheadTick = Math.max(0, Math.min(tick, total));
        this.isPlaying = false;
        this.onTickChange?.(this.playheadTick, total);
    }

    /** Seek to a fractional position (0..1). */
    seekFraction(fraction: number): void {
        this.seek(Math.round(fraction * this.getTotalTicks()));
    }

    /** Step forward one frame (pause + advance). */
    stepForward(): void {
        this.isPlaying = false;
        this.playheadTick = Math.min(this.playheadTick + 1, this.getTotalTicks());
        this.onTickChange?.(this.playheadTick, this.getTotalTicks());
    }

    /** Step backward one frame (pause + rewind). */
    stepBackward(): void {
        this.isPlaying = false;
        this.playheadTick = Math.max(this.playheadTick - 1, 0);
        this.onTickChange?.(this.playheadTick, this.getTotalTicks());
    }

    /** Start/resume playback. */
    play(): void {
        this.isPlaying = true;
    }

    /** Pause playback. */
    pause(): void {
        this.isPlaying = false;
    }

    /** Check if currently playing. */
    getIsPlaying(): boolean {
        return this.isPlaying;
    }

    /**
     * Advance playhead by one tick (call from game loop).
     * Returns true if playback is still active.
     */
    tick(): boolean {
        if (!this.isPlaying) return false;
        const total = this.getTotalTicks();
        if (this.playheadTick >= total) {
            this.isPlaying = false;
            return false;
        }
        this.playheadTick++;
        this.onTickChange?.(this.playheadTick, total);
        return true;
    }

    /** Get the input mask at the current playhead position. */
    getInputAtPlayhead(): number {
        if (!this.data) return 0;
        // ReplayPlayer.getInputMaskForTick mutates internal state, so we
        // recompute from scratch here (acceptable for scrubbing).
        let mask = 0;
        for (const frame of this.data.frames) {
            if (frame.tick <= this.playheadTick) mask = frame.inputs;
            else break;
        }
        return mask;
    }

    /**
     * "Take Over From Here" — return a new ReplayData that replays from tick 0
     * to the current playhead, then hands control to the player.
     * Used for practice mode: watch a replay, then take over mid-game.
     */
    takeoverFromPlayhead(): ReplayData | null {
        if (!this.data) return null;
        const prefixFrames = this.data.frames.filter((f) => f.tick <= this.playheadTick);
        return {
            ...this.data,
            frames: prefixFrames,
            score: 0,
            lines: 0,
            time: 0,
        };
    }
}

/**
 * GhostRacePlayer — "Race Against Replay Ghost" for Sprint (40L) mode.
 *
 * WHY: Competing against a ghost is the gold-standard practice tool in
 * competitive falling-block games. Players see a translucent overlay of
 * their best (or any shared) run advancing alongside their live board.
 *
 * ARCHITECTURE: Wraps ReplayPlayer and exposes per-tick ghost state
 * (score, lines, board hash) so the renderer can draw a ghost overlay.
 */
export class GhostRacePlayer {
    private replayPlayer = new ReplayPlayer();
    private data: ReplayData | null = null;
    private currentTick = 0;
    private ghostLines = 0;
    private ghostScore = 0;

    /** Load a ghost replay. */
    load(replayJSON: string): boolean {
        const data = this.replayPlayer.loadJSON(replayJSON);
        if (!data) return false;
        this.data = data;
        this.currentTick = 0;
        this.ghostLines = 0;
        this.ghostScore = 0;
        return true;
    }

    /** Advance ghost by one tick (call alongside live game tick). */
    tick(): void {
        this.currentTick++;
        // Derive ghost progress from frame data.
        // Each frame = one input change; we approximate score/lines from
        // the tick ratio since we don't store per-frame board state.
        if (this.data) {
            const totalTicks = this.data.time || 1;
            const ratio = Math.min(this.currentTick / totalTicks, 1.0);
            this.ghostLines = Math.floor(ratio * this.data.lines);
            this.ghostScore = Math.floor(ratio * this.data.score);
        }
    }

    /** Get ghost's current line count (for side-by-side comparison). */
    getGhostLines(): number {
        return this.ghostLines;
    }

    /** Get ghost's current score. */
    getGhostScore(): number {
        return this.ghostScore;
    }

    /** Get ghost's target line count (total lines in ghost replay). */
    getGhostTargetLines(): number {
        return this.data?.lines ?? 0;
    }

    /** Check if ghost has finished. */
    isGhostFinished(): boolean {
        return this.data ? this.currentTick >= (this.data.time || 0) : false;
    }

    /** Get ghost's total time (for "did I beat the ghost?" display). */
    getGhostTotalTime(): number {
        return this.data?.time ?? 0;
    }

    /** Get ghost's final score. */
    getGhostFinalScore(): number {
        return this.data?.score ?? 0;
    }

    /** Get ghost player name (for display). */
    getGhostName(): string {
        return this.data?.playerName ?? 'Ghost';
    }

    /** Check if player has beaten the ghost (more lines in less time). */
    hasPlayerWon(playerLines: number, playerTime: number): boolean {
        if (!this.data) return true;
        if (playerLines > this.data.lines) return true;
        if (playerLines === this.data.lines && playerTime < this.data.time) return true;
        return false;
    }
}
