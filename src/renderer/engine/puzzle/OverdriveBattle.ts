/**
 * OverdriveBattle — Puzzle-Combat Hybrid Boss Encounters ("nD Overdrive Battles").
 *
 * Implements IDEAS.md #3: "Puzzle-Combat Hybrid Boss Encounters".
 * Clearing SRS T-Spins or 4-line combos charges RPG spell meters and sends
 * garbage shockwaves that stagger MMO raid bosses in real time.
 *
 * WHY: Bridges the gap between the PuzzleScene (falling-block gameplay) and
 * the BattleScene (turn-based RPG combat) by making puzzle performance directly
 * impact boss battle outcomes. This creates a skill-based hybrid where players
 * who excel at puzzles gain a combat advantage.
 *
 * ARCHITECTURE:
 * - `OverdriveBattleConfig` defines the boss encounter parameters.
 * - `OverdriveBattle` manages the puzzle-to-combat bridge: tracks line clears,
 *   T-Spins, and combos; converts them to spell charges and garbage rows.
 * - `BossStaggerManager` tracks boss stagger state and damage multipliers.
 *
 * DEPENDENCIES: PuzzleGame (puzzle subsystem), BattleScene (scenes),
 * GameLogic (puzzle subsystem for T-Spin detection).
 */

/** Configuration for an Overdrive Battle encounter. */
export interface OverdriveBattleConfig {
    /** Boss name (displayed in HUD). */
    bossName: string;
    /** Boss max HP. */
    bossMaxHP: number;
    /** Lines needed to charge one spell meter. */
    linesPerSpellCharge: number;
    /** Garbage rows sent per T-Spin. */
    garbagePerTSpin: number;
    /** Garbage rows sent per 4-line clear (Tetris). */
    garbagePerTetris: number;
    /** Garbage rows sent per combo (scaled by combo count). */
    garbagePerCombo: number;
    /** Boss stagger duration in milliseconds when hit by garbage. */
    staggerDurationMs: number;
    /** Damage multiplier during stagger. */
    staggerDamageMultiplier: number;
}

/** Default Overdrive Battle configuration (balanced for 1v1 boss encounters). */
export const DEFAULT_OVERDRIVE_CONFIG: OverdriveBattleConfig = {
    bossName: 'Raid Boss',
    bossMaxHP: 1000,
    linesPerSpellCharge: 10,
    garbagePerTSpin: 4,
    garbagePerTetris: 2,
    garbagePerCombo: 1,
    staggerDurationMs: 5000,
    staggerDamageMultiplier: 2.0,
};

/** Tracks boss stagger state and damage multipliers. */
export class BossStaggerManager {
    private staggeredUntil = 0;
    private staggerDamageMultiplier: number;

    constructor(staggerDurationMs: number, staggerDamageMultiplier: number) {
        this.staggerDamageMultiplier = staggerDamageMultiplier;
        // Store duration for stagger() calls
        this.staggerDurationMs = staggerDurationMs;
    }

    private readonly staggerDurationMs: number;

    /** Stagger the boss for the configured duration. */
    stagger(): void {
        this.staggeredUntil = Date.now() + this.staggerDurationMs;
    }

    /** Check if the boss is currently staggered. */
    isStaggered(): boolean {
        return Date.now() < this.staggeredUntil;
    }

    /** Get the current damage multiplier (1.0 when not staggered). */
    getDamageMultiplier(): number {
        return this.isStaggered() ? this.staggerDamageMultiplier : 1.0;
    }

    /** Get remaining stagger time in milliseconds. */
    getRemainingStaggerMs(): number {
        return Math.max(0, this.staggeredUntil - Date.now());
    }
}

/** Puzzle-Combat Hybrid Boss Encounter manager. */
export class OverdriveBattle {
    readonly config: OverdriveBattleConfig;
    readonly staggerManager: BossStaggerManager;

    /** Current boss HP. */
    bossHP: number;

    /** Spell meter charge (0 to 1). */
    spellCharge = 0;

    /** Total garbage rows sent to the boss. */
    totalGarbageSent = 0;

    /** Current combo count. */
    private comboCount = 0;

    /** Callback when the boss is defeated. */
    onBossDefeated: (() => void) | null = null;

    /** Callback when garbage is sent (for UI effects). */
    onGarbageSent: ((rows: number) => void) | null = null;

    /** Callback when a spell charge is complete. */
    onSpellCharged: (() => void) | null = null;

    constructor(config: Partial<OverdriveBattleConfig> = {}) {
        this.config = { ...DEFAULT_OVERDRIVE_CONFIG, ...config };
        // Config validation — clamp values to safe ranges to prevent division by zero and negative HP
        if (this.config.linesPerSpellCharge <= 0) this.config.linesPerSpellCharge = 10;
        if (this.config.bossMaxHP <= 0) this.config.bossMaxHP = 1000;
        if (this.config.staggerDurationMs < 0) this.config.staggerDurationMs = 0;
        if (this.config.staggerDamageMultiplier < 1.0) this.config.staggerDamageMultiplier = 1.0;
        this.bossHP = this.config.bossMaxHP;
        this.staggerManager = new BossStaggerManager(
            this.config.staggerDurationMs,
            this.config.staggerDamageMultiplier,
        );
    }

    /**
     * Process a line clear event from the puzzle game.
     * Returns garbage rows sent to the boss.
     */
    processLineClear(linesCleared: number, isTSpin: boolean): number {
        // Input validation — clamp to non-negative integer to prevent NaN propagation
        const lines = Math.max(0, Math.floor(linesCleared) || 0);
        if (lines === 0 && !isTSpin) return 0;
        let garbage = 0;

        // T-Spin: high garbage output
        if (isTSpin) {
            garbage += this.config.garbagePerTSpin;
        }

        // Tetris (4-line clear): moderate garbage output
        if (lines >= 4) {
            garbage += this.config.garbagePerTetris;
        }

        // Combo scaling: each consecutive line clear increases combo
        this.comboCount++;
        if (this.comboCount > 1) {
            garbage += this.config.garbagePerCombo * (this.comboCount - 1);
        }

        // Charge spell meter — use epsilon threshold to avoid FP accumulation drift (0.999... vs 1.0)
        this.spellCharge += lines / this.config.linesPerSpellCharge;
        if (this.spellCharge >= 0.999) {
            this.spellCharge = 1.0;
            this.onSpellCharged?.();
        }

        // Send garbage to boss
        if (garbage > 0) {
            this.sendGarbage(garbage);
        }

        return garbage;
    }

    /** Reset combo count (called when no lines are cleared in a turn). */
    resetCombo(): void {
        this.comboCount = 0;
    }

    /** Get the current combo count. */
    getComboCount(): number {
        return this.comboCount;
    }

    /** Send garbage rows to the boss (damage + stagger). */
    private sendGarbage(rows: number): void {
        this.totalGarbageSent += rows;
        const damage = rows * 10 * this.staggerManager.getDamageMultiplier();
        this.bossHP = Math.max(0, this.bossHP - damage);
        this.staggerManager.stagger();
        this.onGarbageSent?.(rows);

        if (this.bossHP <= 0) {
            this.onBossDefeated?.();
        }
    }

    /** Cast a spell (consumes full spell meter). Returns damage dealt. */
    castSpell(): number {
        // Only cast when meter is full — epsilon threshold avoids FP drift
        if (this.spellCharge < 0.999) return 0;
        this.spellCharge = 0;
        // Base spell damage scales with stagger multiplier for burst windows
        const damage = 100 * this.staggerManager.getDamageMultiplier();
        this.bossHP = Math.max(0, this.bossHP - damage);
        if (this.bossHP <= 0) {
            this.onBossDefeated?.();
        }
        return damage;
    }

    /** Get boss HP as a percentage (0 to 1). */
    getBossHPPercent(): number {
        return this.bossHP / this.config.bossMaxHP;
    }

    /** Serialize to JSON for network sync. */
    toJSON(): Record<string, unknown> {
        return {
            config: this.config,
            bossHP: this.bossHP,
            spellCharge: this.spellCharge,
            totalGarbageSent: this.totalGarbageSent,
            comboCount: this.comboCount,
            isStaggered: this.staggerManager.isStaggered(),
        };
    }
}
