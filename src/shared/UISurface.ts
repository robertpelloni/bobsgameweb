/**
 * UISurface — mobile / whitelabel capability gates.
 *
 * WHY (product philosophy):
 *   UIParity decides WHAT is visible (parity vs innovation).
 *   UIVariants decides HOW a visible element is laid out (grid vs list vs …).
 *   UISurface decides WHICH surface we are rendering on and WHAT that surface can do:
 *   a desktop web client, a wrapped mobile app, an Electron shell, or a whitelabeled
 *   branded page. The same feature set is gated by capability (touch HUD, compact
 *   density, haptics, branding, full-bleed canvas) so one source of truth drives every
 *   surface — including the Settings "Mobile Touch HUD Override" and future branded
 *   white-label deployments.
 *
 * Storage keys (one source of truth):
 *   - `mobile-mode-override`        — legacy Settings toggle ("true" forces touch HUD).
 *   - `bobsgame_surface_override`   — explicit surface profile cycle (auto | web | mobile |
 *                                     electron | whitelabel). Wins over auto-detect.
 *   - `bobsgame_brand`              — whitelabel BrandTokens JSON (id, displayName, accent,
 *                                     logoText). Empty means the stock bob's game brand.
 *
 * Syntax note: avoid `?.` / `??` here — the Node `tsx` test runner used by
 * `scripts/run-tests.mjs` cannot parse 2021-targeted optional chaining/nullish output
 * on this toolchain (same constraint as `UIVariants.ts` / `GraphicsPreference.ts`).
 */

import { getPlatform, isMobile, isTouch } from './platform';

export type SurfaceKind = 'web' | 'mobile' | 'electron' | 'whitelabel';

/** `auto` = detect from platform/UA; anything else is an explicit override. */
export type SurfaceOverride = 'auto' | SurfaceKind;

export type SurfaceCapability =
	| 'touch' // virtual D-pad / action buttons / on-screen HUD
	| 'compact' // denser cards, fewer columns, smaller chrome
	| 'haptics' // vibration feedback
	| 'branding' // whitelabel theme tokens (color / typography / logo)
	| 'full-bleed'; // edge-to-edge game canvas (no side chrome)

export type SurfaceDensity = 'comfortable' | 'compact';

export interface BrandTokens {
	id: string;
	displayName: string;
	accent: string;
	logoText: string;
}

export const DEFAULT_BRAND: BrandTokens = {
	id: 'bobsgame',
	displayName: "bob's game",
	accent: '#7c5cff',
	logoText: "bob's game",
};

const MOBILE_OVERRIDE_KEY = 'mobile-mode-override';
const SURFACE_OVERRIDE_KEY = 'bobsgame_surface_override';
const BRAND_KEY = 'bobsgame_brand';

export const SURFACE_OVERRIDES: readonly SurfaceOverride[] = [
	'auto',
	'web',
	'mobile',
	'electron',
	'whitelabel',
];

/**
 * Capability matrix per surface kind. An unlisted capability is unsupported
 * (safe default: we never assume a surface can do more than it advertises).
 * `branding` is available on every surface — whitelabel simply *exercises* it
 * by shipping custom BrandTokens; stock web/mobile also accept a brand so a
 * rebrand does not require a new surface kind.
 */
const CAPABILITIES: Record<SurfaceKind, readonly SurfaceCapability[]> = {
	web: ['haptics', 'branding'],
	mobile: ['touch', 'compact', 'haptics', 'branding', 'full-bleed'],
	electron: ['haptics', 'branding'],
	whitelabel: ['touch', 'compact', 'haptics', 'branding', 'full-bleed'],
};

const DENSITY: Record<SurfaceKind, SurfaceDensity> = {
	web: 'comfortable',
	mobile: 'compact',
	electron: 'comfortable',
	whitelabel: 'compact',
};

function safeGet(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function safeSet(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* storage unavailable — value stays in-memory for this session */
	}
}

function safeRemove(key: string): void {
	try {
		localStorage.removeItem(key);
	} catch {
		/* ignore */
	}
}

class UISurfaceClass {
	/** Explicit profile override (`auto` = detect). */
	public getOverride(): SurfaceOverride {
		const raw = safeGet(SURFACE_OVERRIDE_KEY);
		if (raw === null || raw === '') return 'auto';
		const idx = SURFACE_OVERRIDES.indexOf(raw as SurfaceOverride);
		return idx >= 0 ? (SURFACE_OVERRIDES[idx] as SurfaceOverride) : 'auto';
	}

	public setOverride(kind: SurfaceOverride): void {
		if (kind === 'auto') {
			safeRemove(SURFACE_OVERRIDE_KEY);
			return;
		}
		safeSet(SURFACE_OVERRIDE_KEY, kind);
	}

	/** Cycle auto -> web -> mobile -> electron -> whitelabel -> auto. Returns the new value. */
	public cycleOverride(): SurfaceOverride {
		const current = this.getOverride();
		const idx = Math.max(0, SURFACE_OVERRIDES.indexOf(current));
		const next = SURFACE_OVERRIDES[(idx + 1) % SURFACE_OVERRIDES.length] as SurfaceOverride;
		this.setOverride(next);
		return next;
	}

	/**
	 * Legacy Settings "Mobile Touch HUD Override" — kept as its own key so the
	 * existing toggle and Reset Defaults keep working. `true` forces touch HUD
	 * and promotes an auto-detected surface to `mobile`.
	 */
	public isMobileOverride(): boolean {
		return safeGet(MOBILE_OVERRIDE_KEY) === 'true';
	}

	public setMobileOverride(on: boolean): void {
		if (on) {
			safeSet(MOBILE_OVERRIDE_KEY, 'true');
		} else {
			safeRemove(MOBILE_OVERRIDE_KEY);
		}
	}

	/** Resolved surface kind: explicit override > mobile HUD override > auto-detect. */
	public kind(): SurfaceKind {
		const override = this.getOverride();
		if (override !== 'auto') return override;
		if (this.isMobileOverride()) return 'mobile';
		if (getPlatform() === 'electron') return 'electron';
		if (isMobile()) return 'mobile';
		return 'web';
	}

	/** Should a capability be available on the current surface? */
	public supports(capability: SurfaceCapability): boolean {
		const kind = this.kind();
		const list = CAPABILITIES[kind];
		// Touch HUD is additionally forced on by the Settings override even if
		// the resolved kind somehow lacks the flag (e.g. future kinds).
		if (capability === 'touch' && this.isMobileOverride()) return true;
		// Physical touch hardware also earns the touch HUD on any kind.
		if (capability === 'touch' && isTouch()) return true;
		return list.indexOf(capability) >= 0;
	}

	/** Layout density for cards / chrome on the current surface. */
	public density(): SurfaceDensity {
		return DENSITY[this.kind()];
	}

	/**
	 * Whitelabel brand tokens. Custom tokens only apply when a brand has been
	 * stored AND the surface is `whitelabel` (or branding is otherwise engaged
	 * via a stored brand id) — stock surfaces always render the bob's game brand.
	 */
	public brand(): BrandTokens {
		const raw = safeGet(BRAND_KEY);
		if (raw === null || raw === '') return DEFAULT_BRAND;
		try {
			const parsed = JSON.parse(raw) as Partial<BrandTokens>;
			const id = typeof parsed.id === 'string' && parsed.id !== '' ? parsed.id : DEFAULT_BRAND.id;
			const displayName =
				typeof parsed.displayName === 'string' && parsed.displayName !== ''
					? parsed.displayName
					: DEFAULT_BRAND.displayName;
			const accent =
				typeof parsed.accent === 'string' && parsed.accent !== '' ? parsed.accent : DEFAULT_BRAND.accent;
			const logoText =
				typeof parsed.logoText === 'string' && parsed.logoText !== ''
					? parsed.logoText
					: DEFAULT_BRAND.logoText;
			return { id, displayName, accent, logoText };
		} catch {
			return DEFAULT_BRAND; // corrupted store never breaks rendering
		}
	}

	/** Persist custom whitelabel tokens (or clear with null to restore stock). */
	public setBrand(tokens: BrandTokens | null): void {
		if (tokens === null) {
			safeRemove(BRAND_KEY);
			return;
		}
		safeSet(BRAND_KEY, JSON.stringify(tokens));
	}

	/** True when custom brand tokens are in play. */
	public isWhitelabeled(): boolean {
		return this.brand().id !== DEFAULT_BRAND.id;
	}

	/**
	 * Composite gate used by customer-facing surfaces: an element tagged
	 * `tier` (UIParity) is only shown when both the parity mode AND the surface
	 * capabilities allow it. `required` lists capabilities the element needs
	 * (empty = no extra surface requirement).
	 */
	public allows(
		parityVisible: boolean,
		required: readonly SurfaceCapability[] = []
	): boolean {
		if (!parityVisible) return false;
		for (let i = 0; i < required.length; i++) {
			const cap = required[i];
			if (cap === undefined) continue;
			if (!this.supports(cap)) return false;
		}
		return true;
	}

	/** Clear every surface override + brand (Settings "Reset Defaults"). */
	public reset(): void {
		safeRemove(SURFACE_OVERRIDE_KEY);
		safeRemove(MOBILE_OVERRIDE_KEY);
		safeRemove(BRAND_KEY);
	}
}

export const UISurface = new UISurfaceClass();
