/**
 * help-layout.test.ts — UIVariants fourth surface: help.layout.
 *
 * Guards the contract: the Help manual A/B harness keys off `help.layout`
 * (`scroll` default | `accordion` | `twopane`), the same persisted store as
 * dashboard/leaderboard/inventory variants. If this breaks, the Help toggle and
 * the in-scene L key silently stop driving the layout.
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
UIVariants.set('help.layout', 'scroll');

assertEqual(UIVariants.get('help.layout', 'scroll'), 'scroll', 'default is scroll');
assertEqual(UIVariants.get('help.layout', 'accordion'), 'scroll', 'explicit store value wins over default');

UIVariants.set('help.layout', 'accordion');
assertEqual(UIVariants.get('help.layout', 'scroll'), 'accordion', 'accordion persists');

UIVariants.set('help.layout', 'twopane');
assertEqual(UIVariants.get('help.layout', 'scroll'), 'twopane', 'twopane persists');

const cycled = UIVariants.cycle('help.layout', ['scroll', 'accordion', 'twopane'], 'scroll');
assertEqual(cycled, 'scroll', 'cycle twopane -> scroll');
assertEqual(UIVariants.get('help.layout', 'accordion'), 'scroll', 'cycle writes through');

const cycled2 = UIVariants.cycle('help.layout', ['scroll', 'accordion', 'twopane'], 'scroll');
assertEqual(cycled2, 'accordion', 'cycle scroll -> accordion');

const cycled3 = UIVariants.cycle('help.layout', ['scroll', 'accordion', 'twopane'], 'scroll');
assertEqual(cycled3, 'twopane', 'cycle accordion -> twopane');

// Unknown keys fall back without inventing a variant.
assertEqual(UIVariants.get('nope.layout', 'scroll'), 'scroll', 'missing key uses default');

console.log(`\nhelp-layout: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
