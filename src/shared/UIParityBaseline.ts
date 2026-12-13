/**
 * UIParityBaseline -- machine-readable per-surface parity baselines.
 *
 * WHY: UI_PARITY.md is the human spec; this module is the contract tests lock to, so the
 * element map cannot silently drift from the tightened competitor baselines (game -> platform
 * -> editor). When a baseline or card tier changes, change it here AND in UI_PARITY.md together.
 *
 * Tier rule (UI_PARITY.md SS2D): pick the surface the element lives on, ask whether that
 * surface's PRIMARY (or a named secondary) competitor shows a 1:1 counterpart. Dashboard cards
 * use the PLATFORM baseline (2B). Untagged = parity (safe default).
 */

export type ParityTier = 'parity' | 'advanced';

export interface SurfaceBaseline {
	/** Stable surface id (matches UIVariants keys / scene grouping). */
	readonly surface: 'game' | 'platform' | 'editor';
	/** The one product whose IA/interaction model we match element-for-element. */
	readonly primary: string;
	/** Named secondary references that can also justify `parity`. */
	readonly secondary: readonly string[];
	/** Closed set of elements the primary competitor shows on this surface. */
	readonly parityElements: readonly string[];
	/** Elements that are beyond the primary (and secondaries) on THIS surface. */
	readonly advancedElements: readonly string[];
}

/** 2A -- falling-block puzzle play (tetris.com). */
export const GAME_BASELINE: SurfaceBaseline = {
	surface: 'game',
	primary: 'tetris.com (modern web Tetris)',
	secondary: ['Tetris Effect', 'Puyo Puyo Tetris', 'Tetr.io'],
	parityElements: [
		'Marathon / Classic rules',
		'Modern SRS stack (7-bag, hold, ghost, next >= 6)',
		'Hard drop / soft drop / lock delay',
		'Score, level, lines, timer readouts',
		'T-spin, B2B, combo recognition',
		'Sprint / Ultra-style timed modes',
		'Pause menu (resume, restart, settings, quit)',
		'Game over -> score entry / replay',
		'Controls settings (DAS/ARR, keybinds)',
		'Replay save + watch',
		'Multiplayer versus (rooms, matchmaking)',
		'Interactive tutorial / how to play',
	],
	advancedElements: [
		'Custom Rule Puzzle',
		'Arena Battle / Boss Rush / turn-based battle hybrids',
		'Fishing Mini-Game',
		'RPG inventory / economy / skill tree / crafting',
		'Save / Load Slots',
		'Co-op Party Manager / Tournament Brackets',
		'Quest / Journal / Bestiary / World Map codex',
		'In-game authoring toolchain',
		'Engine / tech showcases',
		'Infra telemetry',
	],
};

/** 2B -- platform shell (Roblox player home). Dashboard cards use THIS baseline. */
export const PLATFORM_BASELINE: SurfaceBaseline = {
	surface: 'platform',
	primary: 'Roblox (player-facing home)',
	secondary: ['Core', 'itch.io'],
	parityElements: [
		'Classic Puzzle',
		'Modern SRS Puzzle',
		'Interactive Tutorial',
		'Watch Last Replay',
		'Play Multiplayer Puzzle',
		'Multiplayer Lobby',
		'Online Account & Sync',
		'Global Leaderboard',
		'Local High Scores',
		'ELO Rankings & Tiers',
		'Achievements & Badges',
		'Settings & Options',
		'Help & Controls Manual',
		'Daily Challenge',
		'Display Mode \u2014 Parity \u21c4 Innovation',
		'Dashboard Layout \u2014 Grid \u21c4 List \u21c4 Comfortable',
		'Leaderboard Layout \u2014 Podium \u21c4 List \u21c4 Bars',
		'Inventory Layout \u2014 Grid \u21c4 List',
		'Help Layout — Scroll ⇄ Accordion ⇄ Two-Pane',
		'Surface Profile \u2014 Auto \u21c4 Web \u21c4 Mobile \u21c4 Whitelabel',
		'Branded (whitelabel) game pages',
	],
	advancedElements: [
		'MMO World (TOWNYUU)',
		'Play RPG Story Engine',
		'Play Custom Rule Puzzle',
		'Share Replay Link',
		'Arena Battle',
		'Demo Turn-Based Battle',
		'Boss Rush Gauntlet',
		'Fishing Mini-Game',
		'Inventory & Equipment',
		'Merchant Shop & Trading',
		'Skill Tree',
		'Crafting & Synthesis',
		'Save / Load Slots',
		'Co-op Party Manager',
		'Tournament Brackets',
		'Active Quest Log',
		'Story & Lore Journal',
		'World Map Overview',
		'Creature Bestiary',
		'Custom Game Rule Editor',
		'World Database Editor',
		'Pixel Sprite Editor',
		'Event Sheet Editor',
		'Game Sequence Editor',
		'Hetzner Cloud Status',
		'WebGPU Compute Demo',
		'Audio FFT Visualizer',
		'Engine Stress Benchmark',
		'nD Handheld & Spatial Demo',
	],
};

/** 2C -- editor / omni engine IDE (GameMaker). */
export const EDITOR_BASELINE: SurfaceBaseline = {
	surface: 'editor',
	primary: 'GameMaker (2D IDE)',
	secondary: ['Construct', 'RPG Maker', 'Defold', 'Phaser', 'LOVE'],
	parityElements: [
		'Pixel / sprite editor',
		'Object / piece editor with rotations',
		'Rule editor (gravity, randomizer, scoring)',
		'Event sheet editor',
		'Game sequence editor',
		'Map / world editor',
		'Template library + preset slots',
		'Import / export / share',
		'Preview / playtest from editor',
	],
	advancedElements: [
		'Live custom-rule summaries',
		'Conversion pair editing',
		'Rotation normalize / center / cleanup helpers',
		'Symmetry / duplicate rotation hints',
		'Analytics hints',
		'Recent action breadcrumbs',
		'Share-import history',
		'Block gameplay hooks with richer palettes',
	],
};

/** All three baselines, in tightening order (game -> platform -> editor). */
export const SURFACE_BASELINES: readonly SurfaceBaseline[] = [
	GAME_BASELINE,
	PLATFORM_BASELINE,
	EDITOR_BASELINE,
];

/**
 * Dashboard (`MainMenuScene`) card labels whose `tier` must be `parity` under the 2B platform
 * baseline. Labels are the English `MenuItem.label` strings. Layout/surface framework switches
 * are parity because they are the harness controls themselves (UI_PARITY.md SS3).
 */
export const DASHBOARD_PARITY_LABELS: readonly string[] = [
	'Classic Puzzle',
	'Modern SRS Puzzle',
	'Interactive Tutorial',
	'Watch Last Replay',
	'Play Multiplayer Puzzle',
	'Multiplayer Lobby',
	'Online Account & Sync',
	'Global Leaderboard',
	'Local High Scores',
	'ELO Rankings & Tiers',
	'Achievements & Badges',
	'Settings & Options',
	'Help & Controls Manual',
	'Display Mode \u2014 Parity \u21c4 Innovation',
	'Dashboard Layout \u2014 Grid \u21c4 List \u21c4 Comfortable',
	'Leaderboard Layout \u2014 Podium \u21c4 List \u21c4 Bars',
	'Inventory Layout \u2014 Grid \u21c4 List',
	'Help Layout — Scroll ⇄ Accordion ⇄ Two-Pane',
	'Surface Profile \u2014 Auto \u21c4 Web \u21c4 Mobile \u21c4 Whitelabel',
];

/**
 * Dashboard card labels that MUST be `advanced` under the 2B platform baseline.
 * The authoring toolchain is the canonical surface-relative example: advanced here (2B),
 * parity on the editor surface (2C).
 */
export const DASHBOARD_ADVANCED_LABELS: readonly string[] = [
	'MMO World (TOWNYUU)',
	'Play RPG Story Engine',
	'Play Custom Rule Puzzle',
	'Share Replay Link',
	'Arena Battle',
	'Demo Turn-Based Battle',
	'Boss Rush Gauntlet',
	'Fishing Mini-Game',
	'Inventory & Equipment',
	'Merchant Shop & Trading',
	'Skill Tree',
	'Crafting & Synthesis',
	'Save / Load Slots',
	'Custom Game Rule Editor',
	'World Database Editor',
	'Pixel Sprite Editor',
	'Event Sheet Editor',
	'Game Sequence Editor',
	'Co-op Party Manager',
	'Tournament Brackets',
	'Active Quest Log',
	'Story & Lore Journal',
	'World Map Overview',
	'Creature Bestiary',
	'Hetzner Cloud Status',
	'WebGPU Compute Demo',
	'Audio FFT Visualizer',
	'Engine Stress Benchmark',
	'nD Handheld & Spatial Demo',
];

/** Resolve the expected tier for a dashboard label under the 2B baseline. */
export function expectedDashboardTier(label: string): ParityTier {
	if (DASHBOARD_ADVANCED_LABELS.includes(label)) return 'advanced';
	return 'parity';
}
