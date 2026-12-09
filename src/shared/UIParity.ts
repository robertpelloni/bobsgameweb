/**
 * UIParity — the customer-facing display-mode switch.
 *
 * WHY (product philosophy):
 *   Our customer-facing surfaces must be able to render in two modes:
 *
 *   1. PARITY (default)  — show only what comparable competing products show, in the same
 *      layout/function. This makes it unmistakable that "we do everything they do." Every
 *      element here has a 1:1 counterpart on a competing product (see UI_PARITY.md).
 *
 *   2. INNOVATION        — reveal everything we've built that goes BEYOND the competition or
 *      is unique to us. Nothing is deleted — superior features are simply hidden behind this
 *      switch so the default view stays a clean competitor match, and flipping the switch
 *      demonstrates "…and we also do much more."
 *
 *   Keeping both live lets us A/B layout variations, learn from implementing the same element
 *   multiple ways, and continuously reorder for maximum intuitiveness — while never losing a
 *   single feature. The mode is persisted so a user's choice sticks across sessions.
 *
 * This module is intentionally tiny and dependency-free so it can gate any surface (web UI,
 * web client, a wrapped mobile app, or whitelabeled branded pages) from one source of truth.
 */

export type DisplayMode = 'parity' | 'innovation';

const STORAGE_KEY = 'bobsgame_display_mode';
const DEFAULT_MODE: DisplayMode = 'parity'; // competitor-matching view is the default

type ModeListener = (mode: DisplayMode) => void;

class UIParityClass {
	private mode: DisplayMode;
	private listeners: ModeListener[] = [];

	constructor() {
		this.mode = this.load();
	}

	/** Current display mode (parity unless the user has flipped the switch). */
	public get(): DisplayMode {
		return this.mode;
	}

	public isParity(): boolean {
		return this.mode === 'parity';
	}

	public isInnovation(): boolean {
		return this.mode === 'innovation';
	}

	/** Set the mode explicitly and notify subscribers. */
	public set(mode: DisplayMode): void {
		if (mode === this.mode) return;
		this.mode = mode;
		this.persist();
		for (const l of this.listeners) l(mode);
	}

	/** "Flip the switch": parity <-> innovation. */
	public toggle(): DisplayMode {
		this.set(this.mode === 'parity' ? 'innovation' : 'parity');
		return this.mode;
	}

	/**
	 * Should a customer-facing element be visible in the current mode?
	 * `tier` defaults to 'parity' — so an untagged element shows in BOTH modes (safe default:
	 * we never accidentally hide a competitor-matching feature). Only explicitly-'advanced'
	 * elements are hidden in parity mode.
	 */
	public visible(tier: 'parity' | 'advanced' = 'parity'): boolean {
		return tier === 'parity' || this.mode === 'innovation';
	}

	/** Subscribe to mode changes (returns an unsubscribe fn). */
	public onChange(listener: ModeListener): () => void {
		this.listeners.push(listener);
		return () => {
			this.listeners = this.listeners.filter((l) => l !== listener);
		};
	}

	private load(): DisplayMode {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			return raw === 'innovation' || raw === 'parity' ? raw : DEFAULT_MODE;
		} catch {
			return DEFAULT_MODE;
		}
	}

	private persist(): void {
		try {
			localStorage.setItem(STORAGE_KEY, this.mode);
		} catch {
			/* storage unavailable — mode stays in-memory for this session */
		}
	}
}

export const UIParity = new UIParityClass();
