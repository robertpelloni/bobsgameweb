/**
 * surface-gates.test.ts — UISurface mobile/whitelabel capability gates.
 *
 * Guards the contract: one module answers WHICH surface we are on (web / mobile /
 * electron / whitelabel) and WHAT it can do (touch HUD, compact density, haptics,
 * branding, full-bleed), including the legacy Settings `mobile-mode-override`
 * key and whitelabel BrandTokens. If this breaks, the Touch HUD override and any
 * future branded page silently stop respecting the surface profile.
 */

import { UISurface, DEFAULT_BRAND, SURFACE_OVERRIDES } from '../shared/UISurface';
import { UIParity } from '../shared/UIParity';
import {
	SURFACE_BASELINES,
	GAME_BASELINE,
	PLATFORM_BASELINE,
	EDITOR_BASELINE,
	DASHBOARD_PARITY_LABELS,
	DASHBOARD_ADVANCED_LABELS,
	expectedDashboardTier,
} from '../shared/UIParityBaseline';

let passed = 0;
let failed = 0;

function assertEqual(actual: unknown, expected: unknown, message: string): void {
	if (JSON.stringify(actual) === JSON.stringify(expected)) {
		passed++;
		console.log(`  ok  ${message}`);
	} else {
		failed++;
		console.error(
			`  FAIL ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
		);
	}
}

function assertTrue(actual: boolean, message: string): void {
	assertEqual(actual, true, message);
}

function assertFalse(actual: boolean, message: string): void {
	assertEqual(actual, false, message);
}

// Minimal localStorage mock (Node has none).
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
	getItem: (k: string): string | null => {
		const v = store.get(k);
		return v === undefined ? null : v;
	},
	setItem: (k: string, v: string): void => {
		store.set(k, String(v));
	},
	removeItem: (k: string): void => {
		store.delete(k);
	},
};

// Ensure a clean slate (singleton — reset() clears every surface key).
UISurface.reset();
store.clear();

console.log('surface-gates.test.ts');

// --- default auto-detect (Node has no navigator/window -> web) ---
assertEqual(UISurface.getOverride(), 'auto', 'default override is auto');
assertEqual(UISurface.kind(), 'web', 'auto-detects web when no UA/platform signals');
assertEqual(UISurface.density(), 'comfortable', 'web density is comfortable');
assertFalse(UISurface.supports('touch'), 'web does not advertise touch HUD');
assertTrue(UISurface.supports('haptics'), 'web advertises haptics');
assertTrue(UISurface.supports('branding'), 'web advertises branding');
assertFalse(UISurface.supports('full-bleed'), 'web does not advertise full-bleed');
assertFalse(UISurface.supports('compact'), 'web does not advertise compact');

// --- legacy Settings "Mobile Touch HUD Override" ---
UISurface.setMobileOverride(true);
assertTrue(UISurface.isMobileOverride(), 'mobile override writes true');
assertEqual(UISurface.kind(), 'mobile', 'mobile override promotes kind to mobile');
assertTrue(UISurface.supports('touch'), 'mobile override forces touch HUD');
assertEqual(UISurface.density(), 'compact', 'mobile density is compact');
assertTrue(UISurface.supports('full-bleed'), 'mobile advertises full-bleed');

UISurface.setMobileOverride(false);
assertFalse(UISurface.isMobileOverride(), 'mobile override clears (not stored as "false")');
assertEqual(UISurface.kind(), 'web', 'clearing mobile override returns to web');

// --- explicit surface profile cycle ---
UISurface.setOverride('mobile');
assertEqual(UISurface.kind(), 'mobile', 'explicit mobile override wins over auto-detect');
assertTrue(UISurface.supports('touch'), 'explicit mobile supports touch');

UISurface.setOverride('whitelabel');
assertEqual(UISurface.kind(), 'whitelabel', 'explicit whitelabel override');
assertEqual(UISurface.density(), 'compact', 'whitelabel density is compact');
assertTrue(UISurface.supports('branding'), 'whitelabel advertises branding');
assertTrue(UISurface.supports('touch'), 'whitelabel advertises touch (branded mobile pages)');

UISurface.setOverride('electron');
assertEqual(UISurface.kind(), 'electron', 'explicit electron override');
assertFalse(UISurface.supports('touch'), 'electron does not advertise touch');
assertFalse(UISurface.supports('full-bleed'), 'electron does not advertise full-bleed');

UISurface.setOverride('auto');
assertEqual(UISurface.getOverride(), 'auto', 'setOverride(auto) clears the stored override');

// cycle: auto -> web -> mobile -> electron -> whitelabel -> auto
UISurface.reset();
assertEqual(UISurface.cycleOverride(), 'web', 'cycle auto -> web');
assertEqual(UISurface.cycleOverride(), 'mobile', 'cycle web -> mobile');
assertEqual(UISurface.cycleOverride(), 'electron', 'cycle mobile -> electron');
assertEqual(UISurface.cycleOverride(), 'whitelabel', 'cycle electron -> whitelabel');
assertEqual(UISurface.cycleOverride(), 'auto', 'cycle whitelabel -> auto');
assertEqual(UISurface.getOverride(), 'auto', 'cycle wraps back to auto');
assertEqual(SURFACE_OVERRIDES.length, 5, 'override list has auto + 4 kinds');

// invalid stored override falls back to auto
store.set('bobsgame_surface_override', 'not-a-kind');
assertEqual(UISurface.getOverride(), 'auto', 'invalid override string falls back to auto');
UISurface.reset();

// --- whitelabel BrandTokens ---
assertEqual(UISurface.brand(), DEFAULT_BRAND, 'no brand stored -> stock bob\'s game tokens');
assertFalse(UISurface.isWhitelabeled(), 'stock brand is not whitelabeled');

const custom = {
	id: 'acme-play',
	displayName: 'Acme Play',
	accent: '#ff6600',
	logoText: 'ACME',
};
UISurface.setBrand(custom);
assertEqual(UISurface.brand(), custom, 'custom brand tokens persist');
assertTrue(UISurface.isWhitelabeled(), 'custom brand is whitelabeled');

// Partial / corrupt brand never breaks rendering — falls back field-by-field or wholly.
store.set('bobsgame_brand', '{"id":"x"}');
const partial = UISurface.brand();
assertEqual(partial.id, 'x', 'partial brand keeps id');
assertEqual(partial.displayName, DEFAULT_BRAND.displayName, 'partial brand fills displayName');
assertEqual(partial.accent, DEFAULT_BRAND.accent, 'partial brand fills accent');
assertEqual(partial.logoText, DEFAULT_BRAND.logoText, 'partial brand fills logoText');

store.set('bobsgame_brand', '{not json');
assertEqual(UISurface.brand(), DEFAULT_BRAND, 'corrupt brand JSON falls back to stock');

UISurface.setBrand(null);
assertEqual(UISurface.brand(), DEFAULT_BRAND, 'setBrand(null) restores stock tokens');
assertFalse(UISurface.isWhitelabeled(), 'cleared brand is not whitelabeled');

// --- composite gate (UIParity tier + surface capabilities) ---
UISurface.reset();
UISurface.setOverride('web');
assertTrue(UISurface.allows(true, []), 'parity element with no capability needs shows on web');
assertFalse(UISurface.allows(false, []), 'hidden parity element stays hidden');
assertTrue(UISurface.allows(true, ['haptics']), 'haptics element shows on web');
assertFalse(UISurface.allows(true, ['touch']), 'touch-only element hidden on web');
assertFalse(UISurface.allows(false, ['haptics']), 'parity-hidden element hidden even if capable');

UISurface.setOverride('mobile');
assertTrue(UISurface.allows(true, ['touch', 'full-bleed']), 'touch+full-bleed element shows on mobile');
assertFalse(UISurface.allows(true, ['touch', 'branding', 'nonsense' as never]), 'unknown capability is unsupported');

// mobile override forces touch even on web kind
UISurface.reset();
UISurface.setOverride('web');
UISurface.setMobileOverride(true);
// kind is still web because explicit override wins, but touch HUD is forced
assertEqual(UISurface.kind(), 'web', 'explicit web override wins kind over mobile HUD');
assertTrue(UISurface.supports('touch'), 'mobile HUD override still forces touch capability');
assertTrue(UISurface.allows(true, ['touch']), 'composite gate honors forced touch HUD');

// reset clears everything
UISurface.reset();
assertEqual(UISurface.getOverride(), 'auto', 'reset clears surface override');
assertFalse(UISurface.isMobileOverride(), 'reset clears mobile override');
assertEqual(UISurface.brand(), DEFAULT_BRAND, 'reset clears brand');
assertEqual(UISurface.kind(), 'web', 'reset returns to auto-detected web');

// --- MainMenuScene dashboard card filter contract ---
// The dashboard filters cards with exactly:
//   UISurface.allows(UIParity.visible(tier ?? 'parity'), requires ?? [])
// so a card's `requires` can hide it on a surface that cannot support it.
UISurface.reset();
UIParity.set('parity');
const dashboardShows = (tier: 'parity' | 'advanced' | undefined, requires: readonly string[] = []): boolean =>
	UISurface.allows(UIParity.visible(tier === undefined ? 'parity' : tier), requires as never);

assertTrue(dashboardShows(undefined), 'untagged card shows in parity on web (safe default)');
assertTrue(dashboardShows('parity'), 'parity card shows in parity on web');
assertFalse(dashboardShows('advanced'), 'advanced card hidden in parity mode');

UIParity.set('innovation');
assertTrue(dashboardShows('advanced'), 'advanced card shows in innovation mode');

UISurface.setOverride('mobile');
UIParity.set('parity');
assertTrue(dashboardShows('parity', ['touch', 'full-bleed']), 'touch+full-bleed card shows on mobile');
assertTrue(dashboardShows('parity', ['touch']), 'touch-requiring card shows on mobile surface');

UISurface.setOverride('web');
assertFalse(dashboardShows('parity', ['touch']), 'touch-requiring card hidden on desktop web');
assertTrue(dashboardShows('parity', ['branding']), 'branding-requiring card shows on web');

UIParity.set('parity');
UISurface.reset();


// --- Per-surface parity baseline contract (UI_PARITY.md SS2 / UIParityBaseline) ---
// Tightened competitor baselines: game (tetris.com) -> platform (Roblox) -> editor (GameMaker).
// Dashboard cards classify against the PLATFORM baseline; the authoring toolchain is the
// canonical surface-relative example (advanced on platform, parity on editor).
assertEqual(SURFACE_BASELINES.length, 3, 'three surfaces: game -> platform -> editor');
assertEqual(SURFACE_BASELINES[0], GAME_BASELINE, 'first baseline is game');
assertEqual(SURFACE_BASELINES[1], PLATFORM_BASELINE, 'second baseline is platform');
assertEqual(SURFACE_BASELINES[2], EDITOR_BASELINE, 'third baseline is editor');

assertTrue(GAME_BASELINE.primary.length > 0, 'game baseline names a primary competitor');
assertTrue(PLATFORM_BASELINE.primary.includes('Roblox'), 'platform primary is Roblox player home');
assertTrue(EDITOR_BASELINE.primary.includes('GameMaker'), 'editor primary is GameMaker');
assertTrue(PLATFORM_BASELINE.secondary.length > 0, 'platform baseline has secondary references');
assertTrue(GAME_BASELINE.parityElements.length > 0, 'game baseline has parity elements');
assertTrue(EDITOR_BASELINE.parityElements.length > 0, 'editor baseline has parity elements');

// Every dashboard parity label must be justified by the platform baseline's parity set.
for (const label of DASHBOARD_PARITY_LABELS) {
	assertTrue(
		PLATFORM_BASELINE.parityElements.includes(label),
		`platform baseline justifies parity card: ${label}`
	);
	assertEqual(expectedDashboardTier(label), 'parity', `expected parity tier: ${label}`);
}

// Every dashboard advanced label must be listed as beyond the platform baseline.
for (const label of DASHBOARD_ADVANCED_LABELS) {
	assertTrue(
		PLATFORM_BASELINE.advancedElements.includes(label),
		`platform baseline justifies advanced card: ${label}`
	);
	assertEqual(expectedDashboardTier(label), 'advanced', `expected advanced tier: ${label}`);
}

// No label is both parity and advanced.
for (const label of DASHBOARD_PARITY_LABELS) {
	assertFalse(DASHBOARD_ADVANCED_LABELS.includes(label), `label not in both lists: ${label}`);
}

// Surface-relative rule: authoring toolchain is advanced on the platform surface,
// but its tools are the parity baseline on the editor surface.
assertTrue(
	PLATFORM_BASELINE.advancedElements.includes('Pixel Sprite Editor'),
	'sprite editor is advanced on platform (beyond Roblox separate Studio)'
);
assertTrue(
	EDITOR_BASELINE.parityElements.includes('Pixel / sprite editor'),
	'sprite editor is parity on editor surface (GameMaker counterpart)'
);
assertTrue(
	PLATFORM_BASELINE.advancedElements.includes('Event Sheet Editor'),
	'event sheet editor is advanced on platform'
);
assertTrue(
	EDITOR_BASELINE.parityElements.includes('Event sheet editor'),
	'event sheet editor is parity on editor surface (Construct counterpart)'
);

// Untagged dashboard cards stay parity (safe default).
assertEqual(expectedDashboardTier('Daily Challenge'), 'parity', 'untagged Daily Challenge is parity');
assertEqual(expectedDashboardTier('Something New'), 'parity', 'unknown untagged label defaults to parity');
console.log(`\nsurface-gates: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
