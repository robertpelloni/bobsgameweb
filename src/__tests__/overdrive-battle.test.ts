/**
 * Unit tests for OverdriveBattle — puzzle-combat hybrid boss encounters.
 *
 * Run with: npx tsx src/__tests__/overdrive-battle.test.ts
 */

import { OverdriveBattle, BossStaggerManager, DEFAULT_OVERDRIVE_CONFIG } from '../renderer/engine/puzzle/OverdriveBattle';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
	if (condition) { passed++; console.log(`  ✅ ${message}`); }
	else { failed++; console.error(`  ❌ ${message}`); }
}

function assertEqual(actual: unknown, expected: unknown, message: string): void {
	if (JSON.stringify(actual) === JSON.stringify(expected)) {
		passed++; console.log(`  ✅ ${message}`);
	} else {
		failed++; console.error(`  ❌ ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
	}
}

// ============================================================
// Default Config Tests
// ============================================================

console.log("\n⚙️ Default Config Tests");

{
	assertEqual(DEFAULT_OVERDRIVE_CONFIG.bossMaxHP, 1000, 'Default boss max HP is 1000');
	assertEqual(DEFAULT_OVERDRIVE_CONFIG.linesPerSpellCharge, 10, 'Default lines per spell charge is 10');
	assertEqual(DEFAULT_OVERDRIVE_CONFIG.garbagePerTSpin, 4, 'Default garbage per T-Spin is 4');
	assertEqual(DEFAULT_OVERDRIVE_CONFIG.garbagePerTetris, 2, 'Default garbage per Tetris is 2');
	assertEqual(DEFAULT_OVERDRIVE_CONFIG.garbagePerCombo, 1, 'Default garbage per combo is 1');
	assertEqual(DEFAULT_OVERDRIVE_CONFIG.staggerDurationMs, 5000, 'Default stagger duration is 5000ms');
	assertEqual(DEFAULT_OVERDRIVE_CONFIG.staggerDamageMultiplier, 2.0, 'Default stagger damage multiplier is 2.0');
}

// ============================================================
// OverdriveBattle Constructor Tests
// ============================================================

console.log("\n🏗️ Constructor Tests");

{
	const battle = new OverdriveBattle();
	assertEqual(battle.bossHP, 1000, 'Boss starts at default max HP');
	assertEqual(battle.spellCharge, 0, 'Spell charge starts at 0');
	assertEqual(battle.totalGarbageSent, 0, 'Total garbage starts at 0');
	assertEqual(battle.getComboCount(), 0, 'Combo count starts at 0');

	const custom = new OverdriveBattle({ bossName: 'Test Boss', bossMaxHP: 500 });
	assertEqual(custom.bossHP, 500, 'Custom boss max HP is applied');
	assertEqual(custom.config.bossName, 'Test Boss', 'Custom boss name is applied');
}

// ============================================================
// Line Clear Processing Tests
// ============================================================

console.log("\n🧱 Line Clear Processing Tests");

{
	const battle = new OverdriveBattle();

	// Single line clear (no T-Spin, no Tetris, combo 1 = no combo bonus)
	const garbage1 = battle.processLineClear(1, false);
	assertEqual(garbage1, 0, 'Single line clear sends 0 garbage (no T-Spin, no Tetris, combo 1)');
	assertEqual(battle.getComboCount(), 1, 'Combo count is 1 after first clear');
	assertEqual(battle.spellCharge, 0.1, 'Spell charge is 0.1 after 1 line (1/10)');

	// T-Spin clear
	const battle2 = new OverdriveBattle();
	const garbage2 = battle2.processLineClear(1, true);
	assertEqual(garbage2, 4, 'T-Spin sends 4 garbage rows');
	assertEqual(battle2.totalGarbageSent, 4, 'Total garbage tracks T-Spin output');

	// Tetris (4-line clear)
	const battle3 = new OverdriveBattle();
	const garbage3 = battle3.processLineClear(4, false);
	assertEqual(garbage3, 2, 'Tetris sends 2 garbage rows');
	assertEqual(battle3.spellCharge, 0.4, 'Spell charge is 0.4 after 4 lines (4/10)');

	// T-Spin + Tetris (4-line T-Spin)
	const battle4 = new OverdriveBattle();
	const garbage4 = battle4.processLineClear(4, true);
	assertEqual(garbage4, 6, 'T-Spin Tetris sends 6 garbage rows (4 + 2)');
}

// ============================================================
// Combo Scaling Tests
// ============================================================

console.log("\n🔥 Combo Scaling Tests");

{
	const battle = new OverdriveBattle();
	battle.processLineClear(1, false); // combo 1, no bonus
	const garbage2 = battle.processLineClear(1, false); // combo 2, +1 garbage
	assertEqual(garbage2, 1, 'Combo 2 sends 1 garbage (combo bonus: 1 * (2-1))');
	assertEqual(battle.getComboCount(), 2, 'Combo count is 2');

	const garbage3 = battle.processLineClear(1, false); // combo 3, +2 garbage
	assertEqual(garbage3, 2, 'Combo 3 sends 2 garbage (combo bonus: 1 * (3-1))');

	battle.resetCombo();
	assertEqual(battle.getComboCount(), 0, 'Combo resets to 0');
}

// ============================================================
// Spell Charge Tests
// ============================================================

console.log("\n⚡ Spell Charge Tests");

{
	const battle = new OverdriveBattle();
	let spellChargedFired = false;
	battle.onSpellCharged = () => { spellChargedFired = true; };

	// Charge to full (10 lines = 1.0 charge)
	for (let i = 0; i < 10; i++) {
		battle.processLineClear(1, false);
	}
	assert(Math.abs(battle.spellCharge - 1.0) < 0.001, 'Spell charge reaches 1.0 after 10 lines');
	assert(spellChargedFired, 'onSpellCharged callback fired');

	// Cast spell
	const dmg = battle.castSpell();
	assert(dmg > 0, 'Cast spell returns damage');
	assert(Math.abs(battle.spellCharge) < 0.001, 'Spell charge resets to 0 after cast');
}

// ============================================================
// Boss Stagger Tests
// ============================================================

console.log("\n💫 Boss Stagger Tests");

{
	const battle = new OverdriveBattle();
	assert(!battle.staggerManager.isStaggered(), 'Boss starts un-staggered');
	assertEqual(battle.staggerManager.getDamageMultiplier(), 1.0, 'Damage multiplier is 1.0 when un-staggered');

	// Send garbage to trigger stagger
	battle.processLineClear(1, true); // T-Spin sends garbage
	assert(battle.staggerManager.isStaggered(), 'Boss is staggered after garbage hit');
	assertEqual(battle.staggerManager.getDamageMultiplier(), 2.0, 'Damage multiplier is 2.0 during stagger');
}

// ============================================================
// Boss Defeat Tests
// ============================================================

console.log("\n💀 Boss Defeat Tests");

{
	const battle = new OverdriveBattle({ bossMaxHP: 10 });
	let defeatedFired = false;
	battle.onBossDefeated = () => { defeatedFired = true; };

	// Send enough garbage to defeat
	battle.processLineClear(4, true); // 6 garbage * 10 damage * 2.0 stagger = 120 damage
	assertEqual(battle.bossHP, 0, 'Boss HP is 0 after lethal damage');
	assert(defeatedFired, 'onBossDefeated callback fired');
	assertEqual(battle.getBossHPPercent(), 0, 'Boss HP percent is 0');
}

// ============================================================
// BossStaggerManager Tests
// ============================================================

console.log("\n🎯 BossStaggerManager Tests");

{
	const mgr = new BossStaggerManager(100, 3.0);
	assert(!mgr.isStaggered(), 'Manager starts un-staggered');
	assertEqual(mgr.getDamageMultiplier(), 1.0, 'Multiplier is 1.0 when un-staggered');

	mgr.stagger();
	assert(mgr.isStaggered(), 'Manager is staggered after stagger()');
	assertEqual(mgr.getDamageMultiplier(), 3.0, 'Multiplier is 3.0 during stagger');
	assert(mgr.getRemainingStaggerMs() > 0, 'Remaining stagger time is positive');
}

// ============================================================
// Serialization Tests
// ============================================================

console.log("\n📦 Serialization Tests");

{
	const battle = new OverdriveBattle({ bossName: 'Serialize Boss' });
	battle.processLineClear(3, true);

	const json = battle.toJSON();
	assertEqual(json.bossHP, battle.bossHP, 'JSON bossHP matches');
	assertEqual(json.spellCharge, battle.spellCharge, 'JSON spellCharge matches');
	assertEqual(json.totalGarbageSent, battle.totalGarbageSent, 'JSON totalGarbageSent matches');
	assertEqual(json.comboCount, battle.getComboCount(), 'JSON comboCount matches');
	assert(typeof json.config === 'object', 'JSON config is an object');
	assert(typeof json.isStaggered === 'boolean', 'JSON isStaggered is a boolean');
}

// ============================================================
// Callback Tests
// ============================================================

console.log("\n📞 Callback Tests");

{
	const battle = new OverdriveBattle();
	let garbageCallbackRows = 0;
	battle.onGarbageSent = (rows: number) => { garbageCallbackRows += rows; };

	battle.processLineClear(1, true); // T-Spin sends 4 garbage (combo 1, no bonus)
	assertEqual(garbageCallbackRows, 4, 'onGarbageSent callback received 4 rows');

	battle.processLineClear(4, true); // T-Spin(4) + Tetris(2) + combo2 bonus(1) = 7 garbage
	assertEqual(garbageCallbackRows, 11, 'onGarbageSent callback accumulated 11 rows total (4 + 7)');
}

// ============================================================
// Edge Cases
// ============================================================

console.log("\n🧪 Edge Cases");

{
	// Zero lines cleared
	const battle = new OverdriveBattle();
	const garbage = battle.processLineClear(0, false);
	assertEqual(garbage, 0, 'Zero lines cleared sends 0 garbage');

	// Negative lines (shouldn't happen but shouldn't crash)
	const battle2 = new OverdriveBattle();
	try {
		battle2.processLineClear(-1, false);
		assert(true, 'Negative lines does not crash');
	} catch {
		assert(false, 'Negative lines does not crash');
	}

	// Cast spell without full charge
	const battle3 = new OverdriveBattle();
	const dmg = battle3.castSpell();
	assertEqual(dmg, 0, 'Cast spell without charge returns 0');

	// Boss HP cannot go below 0
	const battle4 = new OverdriveBattle({ bossMaxHP: 1 });
	battle4.processLineClear(4, true);
	assertEqual(battle4.bossHP, 0, 'Boss HP does not go below 0');
}

// ============================================================
// Results
// ============================================================

console.log("\n==================================================");
console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
	console.error(`❌ ${failed} TESTS FAILED`);
	process.exit(1);
} else {
	console.log("✅ ALL TESTS PASSED");
}
