/**
 * inventory-layout.test.ts — UIVariants third surface: inventory.layout.
 *
 * Guards the contract: the Inventory grid/list A/B harness keys off
 * `inventory.layout` (`grid` default | `list`), the same persisted store as
 * dashboard/leaderboard variants. If this breaks, the Inventory toggle and the
 * in-scene L key silently stop driving the layout.
 */

import { UIVariants } from '../shared/UIVariants';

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
};

// Fresh module state per key-set is not available (singleton), so reset by writing defaults.
store.clear();
UIVariants.set('inventory.layout', 'grid');

assertEqual(UIVariants.get('inventory.layout', 'grid'), 'grid', 'default is grid');
assertEqual(UIVariants.get('inventory.layout', 'list'), 'grid', 'explicit store value wins over default');

UIVariants.set('inventory.layout', 'list');
assertEqual(UIVariants.get('inventory.layout', 'grid'), 'list', 'list persists');

const cycled = UIVariants.cycle('inventory.layout', ['grid', 'list'], 'grid');
assertEqual(cycled, 'grid', 'cycle list -> grid');
assertEqual(UIVariants.get('inventory.layout', 'list'), 'grid', 'cycle writes through');

const cycled2 = UIVariants.cycle('inventory.layout', ['grid', 'list'], 'grid');
assertEqual(cycled2, 'list', 'cycle grid -> list');

// Unknown keys fall back without inventing a variant.
assertEqual(UIVariants.get('nope.layout', 'grid'), 'grid', 'missing key uses default');

console.log(`\ninventory-layout: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
