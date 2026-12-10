/**
 * graphics-preference.test.ts — Settings "Hardware Renderer" preference wiring.
 *
 * Guards the contract: one localStorage key (`prefer-webgpu`) drives every WebGPU
 * vs WebGL2 decision, including the deferred lighting backend. LightingSystem
 * reads `readPreferWebGPU()` at construct time; if this test breaks, the Settings
 * toggle silently stops controlling lighting again.
 */

import {
	readPreferWebGPU,
	writePreferWebGPU,
	resolveLightingBackend,
} from '../shared/GraphicsPreference';

let passed = 0;
let failed = 0;

function assertEqual(actual: unknown, expected: unknown, message: string): void {
	if (JSON.stringify(actual) === JSON.stringify(expected)) {
		passed++;
		console.log(`  ✅ ${message}`);
	} else {
		failed++;
		console.error(
			`  ❌ ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
		);
	}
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

console.log('graphics-preference.test.ts');

// --- readPreferWebGPU defaults ---
store.clear();
assertEqual(readPreferWebGPU(), true, 'unset prefer-webgpu defaults to true (prefer WebGPU)');

store.set('prefer-webgpu', 'true');
assertEqual(readPreferWebGPU(), true, 'prefer-webgpu="true" reads as true');

store.set('prefer-webgpu', 'false');
assertEqual(readPreferWebGPU(), false, 'prefer-webgpu="false" reads as false (force WebGL2)');

store.set('prefer-webgpu', 'garbage');
assertEqual(readPreferWebGPU(), true, 'non-false values are treated as prefer WebGPU');

// --- writePreferWebGPU round-trip ---
writePreferWebGPU(false);
assertEqual(store.get('prefer-webgpu'), 'false', 'writePreferWebGPU(false) persists "false"');
assertEqual(readPreferWebGPU(), false, 'round-trip false');

writePreferWebGPU(true);
assertEqual(store.get('prefer-webgpu'), 'true', 'writePreferWebGPU(true) persists "true"');
assertEqual(readPreferWebGPU(), true, 'round-trip true');

// --- resolveLightingBackend matrix ---
assertEqual(
	resolveLightingBackend(true, true, true),
	'webgpu',
	'prefer + available + init-ok -> webgpu deferred'
);
assertEqual(
	resolveLightingBackend(false, true, true),
	'radial',
	'user forced WebGL2 -> radial even if WebGPU works'
);
assertEqual(
	resolveLightingBackend(true, false, true),
	'radial',
	'WebGPU unavailable -> radial fallback'
);
assertEqual(
	resolveLightingBackend(true, true, false),
	'radial',
	'WebGPU init failed -> radial fallback'
);
assertEqual(
	resolveLightingBackend(false, false, false),
	'radial',
	'all off -> radial'
);

console.log(`\nResults: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
