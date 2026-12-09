/**
 * UIVariants — the A/B layout-variation harness.
 *
 * WHY (product philosophy):
 *   Forcing us to implement the SAME customer-facing element in MULTIPLE ways (their layout and
 *   ours, a grid and a list, a sidebar and a tab strip, …) is a deliberate UX lab: we learn which
 *   arrangement is clearest, A/B them live, and continuously reorder/prioritize so the most-used,
 *   highest-value elements lead. This store holds the chosen variant per surface so any element can
 *   render in several interchangeable layouts and we can flip between them at runtime.
 *
 *   It is intentionally independent of UIParity (which decides *what* is visible: competitor-parity
 *   vs our innovation). UIVariants decides *how* a visible element is arranged. Together:
 *     - UIParity  -> WHICH elements show (parity baseline vs full/innovation set).
 *     - UIVariants -> HOW they lay out (grid vs list vs …), switchable for comparison.
 *
 *   A variant is a free-form string per key (e.g. "dashboard.layout" -> "grid" | "list"), so adding
 *   a new variation never requires changing this module — just a new variant name at the surface.
 */

type VariantMap = Record<string, string>;
type VariantListener = (key: string, variant: string) => void;

const STORAGE_KEY = 'bobsgame_ui_variants';

class UIVariantsClass {
	private variants: VariantMap;
	private listeners: VariantListener[] = [];

	constructor() {
		this.variants = this.load();
	}

	/** Get the active variant for a surface key, falling back to `defaultVariant`. */
	public get(key: string, defaultVariant: string): string {
		return this.variants[key] ?? defaultVariant;
	}

	/** Set (and persist) the active variant for a surface key. */
	public set(key: string, variant: string): void {
		if (this.variants[key] === variant) return;
		this.variants[key] = variant;
		this.persist();
		for (const l of this.listeners) l(key, variant);
	}

	/** Cycle through a known list of variants (e.g. grid -> list -> grid). Returns the new one. */
	public cycle(key: string, options: readonly string[], defaultVariant: string): string {
		const current = this.get(key, defaultVariant);
		const idx = Math.max(0, options.indexOf(current));
		const next = options[(idx + 1) % options.length]!;
		this.set(key, next);
		return next;
	}

	/** Subscribe to variant changes (returns an unsubscribe fn). */
	public onChange(listener: VariantListener): () => void {
		this.listeners.push(listener);
		return () => {
			this.listeners = this.listeners.filter((l) => l !== listener);
		};
	}

	private load(): VariantMap {
		try {
			return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as VariantMap;
		} catch {
			return {}; // corrupted store never breaks rendering
		}
	}

	private persist(): void {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.variants));
		} catch {
			/* storage unavailable — variants stay in-memory for this session */
		}
	}
}

export const UIVariants = new UIVariantsClass();
