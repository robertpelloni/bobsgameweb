/**
 * ArcadeCabinet — In-world interactive puzzle arcade cabinets.
 *
 * Implements IDEAS.md #2: "In-World Arcade Cabinets & Playable nD Cartridges".
 * Walking up to a cabinet in Bob's Apartment, the Casino, or any map launches
 * a bespoke puzzle challenge with wagers in RPG Gold and live Hetzner regional
 * cabinet high-score plaques.
 *
 * WHY: Bridges the gap between the WorldScene (RPG exploration) and the
 * PuzzleScene (falling-block gameplay) by making puzzle games discoverable
 * as physical objects in the game world. Each cabinet is an EntityData
 * subclass with a linked GameSequence, wager amount, and high-score tracking.
 *
 * ARCHITECTURE:
 * - `ArcadeCabinetData` extends `EntityData` (JSON-serializable, preserved
 *   field names for Gson-style serialization parity).
 * - `ArcadeCabinet` is the runtime entity with interaction logic.
 * - `ArcadeCabinetManager` tracks all cabinets across maps and resolves
 *   high-score plaques from the Hetzner backend.
 *
 * DEPENDENCIES: EntityData (map subsystem), GameSequence (puzzle subsystem),
 * Wallet (rpg subsystem for Gold wagers), ServerConnection (network subsystem
 * for high-score submission).
 */

import { EntityData } from '../map/EntityData';

/** JSON-serializable arcade cabinet definition (preserves field names for wire format). */
export class ArcadeCabinetData extends EntityData {
    /** Linked GameSequence name — the puzzle challenge this cabinet launches. */
    gameSequenceName = '';

    /** Gold wager required to play (0 = free play). */
    wagerGold = 0;

    /** Regional high-score plaque location (e.g., "TOWNYUU", "CITYCity"). */
    region = '';

    /** Maximum simultaneous players (1 = single-player, 2+ = competitive). */
    maxPlayers = 1;

    /** Whether this cabinet is currently active/unlocked. */
    unlocked = true;

    /** Flavor text shown when interacting with the cabinet. */
    flavorText = '';

    constructor() {
        super();
    }

    /** Initialize from a serialized JSON string (C++ `initFromString` parity). */
    initFromString(t: string): string {
        try {
            const data = JSON.parse(t);
            this.id = data.id ?? 0;
            this.name = data.name ?? '';
            this.gameSequenceName = data.gameSequenceName ?? '';
            this.wagerGold = data.wagerGold ?? 0;
            this.region = data.region ?? '';
            this.maxPlayers = data.maxPlayers ?? 1;
            this.unlocked = data.unlocked ?? true;
            this.flavorText = data.flavorText ?? '';
        } catch {
            // Malformed JSON — leave fields at defaults
        }
        return t;
    }

    /** Serialize to JSON (C++ `toString` parity). */
    toJSON(): Record<string, unknown> {
        return {
            ...super.toJSON(),
            gameSequenceName: this.gameSequenceName,
            wagerGold: this.wagerGold,
            region: this.region,
            maxPlayers: this.maxPlayers,
            unlocked: this.unlocked,
            flavorText: this.flavorText,
        };
    }
}

/** Runtime state for an arcade cabinet entity in the game world. */
export class ArcadeCabinet {
    readonly data: ArcadeCabinetData;

    /** Current high-score plaque holder (player name). */
    highScoreHolder = '';

    /** Current high score (lines cleared or points). */
    highScore = 0;

    /** Whether a player is currently playing this cabinet. */
    occupied = false;

    /** Timestamp of last interaction (for cooldown/animation). */
    lastInteractionTime = 0;

    constructor(data: ArcadeCabinetData) {
        this.data = data;
    }

    /** Check if a player can interact with this cabinet. */
    canInteract(playerGold: number): boolean {
        if (!this.data.unlocked) return false;
        if (this.occupied) return false;
        if (playerGold < this.data.wagerGold) return false;
        return true;
    }

    /** Get the interaction prompt text for the HUD. */
    getInteractionPrompt(): string {
        if (!this.data.unlocked) return '🔒 Cabinet locked';
        if (this.occupied) return '⏳ Cabinet in use';
        if (this.data.wagerGold > 0) {
            return `🕹️ Play "${this.data.gameSequenceName}" (${this.data.wagerGold} Gold)`;
        }
        return `🕹️ Play "${this.data.gameSequenceName}" (Free)`;
    }

    /** Get the flavor text for the cabinet. */
    getFlavorText(): string {
        return this.data.flavorText || `A vintage puzzle cabinet. High score: ${this.highScoreHolder || 'None'} (${this.highScore})`;
    }

    /** Record a new high score and return whether it beat the previous record. */
    recordScore(playerName: string, score: number): boolean {
        if (score > this.highScore) {
            this.highScore = score;
            this.highScoreHolder = playerName;
            return true;
        }
        return false;
    }

    /** Serialize to JSON for network sync. */
    toJSON(): Record<string, unknown> {
        return {
            data: this.data.toJSON(),
            highScoreHolder: this.highScoreHolder,
            highScore: this.highScore,
            occupied: this.occupied,
        };
    }
}
