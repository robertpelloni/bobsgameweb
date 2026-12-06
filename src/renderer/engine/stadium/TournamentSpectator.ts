/**
 * TournamentSpectator — Real-time tournament spectator mode with live leaderboards.
 *
 * Implements IDEAS.md #4: "Tournament Spectator Mode with Real-Time Leaderboards".
 * Provides live bracket visualization, real-time match scores, player stats,
 * and leaderboard updates during tournament matches.
 *
 * WHY: Tournament spectators need live visibility into match progress, scores,
 * and player performance to engage with competitive play. This system provides
 * a real-time data layer that powers spectator UI overlays and leaderboard displays.
 *
 * ARCHITECTURE:
 * - `SpectatorMatch` tracks live match state (scores, rounds, timing).
 * - `SpectatorPlayer` tracks per-player stats (wins, losses, score, streak).
 * - `TournamentSpectatorManager` orchestrates multiple matches and computes
 *   leaderboard rankings in real time.
 *
 * DEPENDENCIES: TournamentManager (stadium subsystem for match scheduling).
 */

/** Live match state for spectator viewing. */
export interface SpectatorMatch {
    matchId: number;
    playerA: string;
    playerB: string;
    scoreA: number;
    scoreB: number;
    round: number;
    status: 'pending' | 'live' | 'complete';
    startTime: number;
    endTime: number | null;
    winner: string | null;
}

/** Per-player tournament statistics. */
export interface SpectatorPlayer {
    name: string;
    wins: number;
    losses: number;
    totalScore: number;
    currentStreak: number;
    bestStreak: number;
    matchesPlayed: number;
    avgScore: number;
}

/** Leaderboard entry with ranking. */
export interface LeaderboardEntry {
    rank: number;
    name: string;
    wins: number;
    losses: number;
    totalScore: number;
    winRate: number;
    currentStreak: number;
}

/** Tournament spectator manager with live leaderboard computation. */
export class TournamentSpectatorManager {
    /** All matches in the tournament. */
    private matches: Map<number, SpectatorMatch> = new Map();

    /** All players in the tournament. */
    private players: Map<string, SpectatorPlayer> = new Map();

    /** Callback when leaderboard updates. */
    onLeaderboardUpdate: ((leaderboard: LeaderboardEntry[]) => void) | null = null;

    /** Callback when a match completes. */
    onMatchComplete: ((match: SpectatorMatch) => void) | null = null;

    /** Callback when a match goes live. */
    onMatchLive: ((match: SpectatorMatch) => void) | null = null;

    /**
     * Register a new match for spectator tracking.
     */
    registerMatch(matchId: number, playerA: string, playerB: string, round: number): void {
        // Input validation — reject duplicate IDs and empty player names
        if (this.matches.has(matchId)) {
            console.warn(`[TournamentSpectator] Match ${matchId} already registered, skipping`);
            return;
        }
        if (!playerA?.trim() || !playerB?.trim()) {
            console.warn('[TournamentSpectator] Player names must be non-empty, skipping');
            return;
        }
        const match: SpectatorMatch = {
            matchId,
            playerA,
            playerB,
            scoreA: 0,
            scoreB: 0,
            round,
            status: 'pending',
            startTime: 0,
            endTime: null,
            winner: null,
        };
        this.matches.set(matchId, match);

        // Register players if not already tracked
        if (!this.players.has(playerA)) {
            this.players.set(playerA, {
                name: playerA,
                wins: 0,
                losses: 0,
                totalScore: 0,
                currentStreak: 0,
                bestStreak: 0,
                matchesPlayed: 0,
                avgScore: 0,
            });
        }
        if (!this.players.has(playerB)) {
            this.players.set(playerB, {
                name: playerB,
                wins: 0,
                losses: 0,
                totalScore: 0,
                currentStreak: 0,
                bestStreak: 0,
                matchesPlayed: 0,
                avgScore: 0,
            });
        }
    }

    /**
     * Start a match (transition from 'pending' to 'live').
     */
    startMatch(matchId: number): void {
        const match = this.matches.get(matchId);
        if (!match) {
            console.warn(`[TournamentSpectator] Cannot start unknown match ${matchId}`);
            return;
        }
        if (match.status !== 'pending') {
            console.warn(`[TournamentSpectator] Match ${matchId} is ${match.status}, cannot start`);
            return;
        }
        match.status = 'live';
        match.startTime = Date.now();
        this.onMatchLive?.(match);
    }

    /**
     * Update match score in real time.
     */
    updateScore(matchId: number, scoreA: number, scoreB: number): void {
        const match = this.matches.get(matchId);
        if (!match || match.status !== 'live') return;
        match.scoreA = scoreA;
        match.scoreB = scoreB;
        this.notifyLeaderboardUpdate();
    }

    /**
     * Complete a match and update player stats.
     */
    completeMatch(matchId: number, winner: string): void {
        const match = this.matches.get(matchId);
        if (!match || match.status !== 'live') {
            console.warn(`[TournamentSpectator] Cannot complete match ${matchId} (status: ${match?.status ?? 'unknown'})`);
            return;
        }
        // Validate winner is one of the two players
        if (winner !== match.playerA && winner !== match.playerB) {
            console.warn(`[TournamentSpectator] Winner ${winner} is not a player in match ${matchId}`);
            return;
        }
        match.status = 'complete';
        match.endTime = Date.now();
        match.winner = winner;

        // Update player stats
        const playerA = this.players.get(match.playerA);
        const playerB = this.players.get(match.playerB);
        if (playerA && playerB) {
            playerA.matchesPlayed++;
            playerB.matchesPlayed++;
            playerA.totalScore += match.scoreA;
            playerB.totalScore += match.scoreB;

            if (winner === match.playerA) {
                playerA.wins++;
                playerB.losses++;
                playerA.currentStreak++;
                playerB.currentStreak = 0;
                playerA.bestStreak = Math.max(playerA.bestStreak, playerA.currentStreak);
            } else {
                playerB.wins++;
                playerA.losses++;
                playerB.currentStreak++;
                playerA.currentStreak = 0;
                playerB.bestStreak = Math.max(playerB.bestStreak, playerB.currentStreak);
            }

            // Update average scores
            playerA.avgScore = playerA.totalScore / playerA.matchesPlayed;
            playerB.avgScore = playerB.totalScore / playerB.matchesPlayed;
        }

        this.onMatchComplete?.(match);
        this.notifyLeaderboardUpdate();
    }

    /**
     * Get current leaderboard sorted by wins, then total score.
     */
    getLeaderboard(): LeaderboardEntry[] {
        const entries: LeaderboardEntry[] = [];
        for (const player of this.players.values()) {
            const totalMatches = player.wins + player.losses;
            entries.push({
                rank: 0, // Assigned after sorting
                name: player.name,
                wins: player.wins,
                losses: player.losses,
                totalScore: player.totalScore,
                winRate: totalMatches > 0 ? player.wins / totalMatches : 0,
                currentStreak: player.currentStreak,
            });
        }

        // Sort by wins (desc), then total score (desc), then win rate (desc)
        entries.sort((a, b) => {
            if (a.wins !== b.wins) return b.wins - a.wins;
            if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
            return b.winRate - a.winRate;
        });

        // Assign ranks
        entries.forEach((entry, i) => {
            entry.rank = i + 1;
        });

        return entries;
    }

    /**
     * Get all live matches.
     */
    getLiveMatches(): SpectatorMatch[] {
        return Array.from(this.matches.values()).filter((m) => m.status === 'live');
    }

    /**
     * Get all matches (pending, live, complete).
     */
    getAllMatches(): SpectatorMatch[] {
        return Array.from(this.matches.values());
    }

    /**
     * Get a specific match by ID.
     */
    getMatch(matchId: number): SpectatorMatch | undefined {
        return this.matches.get(matchId);
    }

    /**
     * Get a specific player by name.
     */
    getPlayer(name: string): SpectatorPlayer | undefined {
        return this.players.get(name);
    }

    /**
     * Notify leaderboard update callback.
     */
    private notifyLeaderboardUpdate(): void {
        if (this.onLeaderboardUpdate) {
            this.onLeaderboardUpdate(this.getLeaderboard());
        }
    }

    /**
     * Serialize to JSON for network broadcast.
     */
    toJSON(): Record<string, unknown> {
        return {
            matches: Array.from(this.matches.values()),
            players: Array.from(this.players.values()),
            leaderboard: this.getLeaderboard(),
        };
    }
}
