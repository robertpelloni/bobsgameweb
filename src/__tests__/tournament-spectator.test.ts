/**
 * Unit tests for TournamentSpectator — real-time leaderboards and match tracking.
 *
 * Run with: npx tsx src/__tests__/tournament-spectator.test.ts
 */

import { TournamentSpectatorManager } from '../renderer/engine/stadium/TournamentSpectator';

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
// Registration Tests
// ============================================================

console.log("\n📝 Registration Tests");

{
	const mgr = new TournamentSpectatorManager();
	mgr.registerMatch(1, 'Alice', 'Bob', 1);

	const match = mgr.getMatch(1);
	assert(match !== undefined, 'Match 1 is registered');
	assertEqual(match?.playerA, 'Alice', 'Match playerA is Alice');
	assertEqual(match?.playerB, 'Bob', 'Match playerB is Bob');
	assertEqual(match?.status, 'pending', 'Match starts as pending');
	assertEqual(match?.scoreA, 0, 'Score A starts at 0');
	assertEqual(match?.scoreB, 0, 'Score B starts at 0');

	const alice = mgr.getPlayer('Alice');
	assert(alice !== undefined, 'Player Alice is registered');
	assertEqual(alice?.wins, 0, 'Alice starts with 0 wins');

	const bob = mgr.getPlayer('Bob');
	assert(bob !== undefined, 'Player Bob is registered');
	assertEqual(bob?.losses, 0, 'Bob starts with 0 losses');
}

// ============================================================
// Match Lifecycle Tests
// ============================================================

console.log("\n🔄 Match Lifecycle Tests");

{
	const mgr = new TournamentSpectatorManager();
	let matchLiveFired = false;
	mgr.onMatchLive = () => { matchLiveFired = true; };

	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.startMatch(1);

	const match = mgr.getMatch(1);
	assertEqual(match?.status, 'live', 'Match is live after startMatch');
	assert(matchLiveFired, 'onMatchLive callback fired');
	assert((match?.startTime ?? 0) > 0, 'Match start time is set');

	// Cannot start an already-live match
	mgr.startMatch(1);
	assertEqual(mgr.getMatch(1)?.status, 'live', 'Match stays live on double start');
}

// ============================================================
// Score Update Tests
// ============================================================

console.log("\n📊 Score Update Tests");

{
	const mgr = new TournamentSpectatorManager();
	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.startMatch(1);
	mgr.updateScore(1, 5, 3);

	const match = mgr.getMatch(1);
	assertEqual(match?.scoreA, 5, 'Score A updated to 5');
	assertEqual(match?.scoreB, 3, 'Score B updated to 3');

	// Cannot update score on pending match
	mgr.registerMatch(2, 'Carol', 'Dave', 1);
	mgr.updateScore(2, 10, 10);
	assertEqual(mgr.getMatch(2)?.scoreA, 0, 'Pending match score unchanged');
}

// ============================================================
// Match Completion Tests
// ============================================================

console.log("\n🏁 Match Completion Tests");

{
	const mgr = new TournamentSpectatorManager();
	let matchCompleteFired = false;
	mgr.onMatchComplete = () => { matchCompleteFired = true; };

	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.startMatch(1);
	mgr.updateScore(1, 10, 5);
	mgr.completeMatch(1, 'Alice');

	const match = mgr.getMatch(1);
	assertEqual(match?.status, 'complete', 'Match is complete');
	assertEqual(match?.winner, 'Alice', 'Winner is Alice');
	assert(matchCompleteFired, 'onMatchComplete callback fired');
	assert((match?.endTime ?? 0) > 0, 'Match end time is set');

	// Player stats updated
	const alice = mgr.getPlayer('Alice');
	assertEqual(alice?.wins, 1, 'Alice has 1 win');
	assertEqual(alice?.losses, 0, 'Alice has 0 losses');
	assertEqual(alice?.currentStreak, 1, 'Alice has streak of 1');
	assertEqual(alice?.totalScore, 10, 'Alice total score is 10');

	const bob = mgr.getPlayer('Bob');
	assertEqual(bob?.wins, 0, 'Bob has 0 wins');
	assertEqual(bob?.losses, 1, 'Bob has 1 loss');
	assertEqual(bob?.currentStreak, 0, 'Bob streak reset to 0');
	assertEqual(bob?.totalScore, 5, 'Bob total score is 5');
}

// ============================================================
// Leaderboard Tests
// ============================================================

console.log("\n🏆 Leaderboard Tests");

{
	const mgr = new TournamentSpectatorManager();

	// Match 1: Alice beats Bob
	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.startMatch(1);
	mgr.completeMatch(1, 'Alice');

	// Match 2: Alice beats Carol
	mgr.registerMatch(2, 'Alice', 'Carol', 1);
	mgr.startMatch(2);
	mgr.completeMatch(2, 'Alice');

	// Match 3: Bob beats Carol
	mgr.registerMatch(3, 'Bob', 'Carol', 1);
	mgr.startMatch(3);
	mgr.completeMatch(3, 'Bob');

	const leaderboard = mgr.getLeaderboard();
	assertEqual(leaderboard.length, 3, 'Leaderboard has 3 entries');
	assertEqual(leaderboard[0].name, 'Alice', 'Alice is rank 1 (2 wins)');
	assertEqual(leaderboard[0].rank, 1, 'Alice rank is 1');
	assertEqual(leaderboard[1].name, 'Bob', 'Bob is rank 2 (1 win)');
	assertEqual(leaderboard[1].rank, 2, 'Bob rank is 2');
	assertEqual(leaderboard[2].name, 'Carol', 'Carol is rank 3 (0 wins)');
	assertEqual(leaderboard[2].rank, 3, 'Carol rank is 3');
}

// ============================================================
// Leaderboard Callback Tests
// ============================================================

console.log("\n📞 Leaderboard Callback Tests");

{
	const mgr = new TournamentSpectatorManager();
	let leaderboardUpdates = 0;
	mgr.onLeaderboardUpdate = () => { leaderboardUpdates++; };

	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.startMatch(1);
	mgr.updateScore(1, 5, 3); // triggers update
	mgr.completeMatch(1, 'Alice'); // triggers update

	assertEqual(leaderboardUpdates, 2, 'Leaderboard updated 2 times (score + complete)');
}

// ============================================================
// Live Matches Tests
// ============================================================

console.log("\n🔴 Live Matches Tests");

{
	const mgr = new TournamentSpectatorManager();
	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.registerMatch(2, 'Carol', 'Dave', 1);
	mgr.registerMatch(3, 'Eve', 'Frank', 1);

	mgr.startMatch(1);
	mgr.startMatch(2);

	const liveMatches = mgr.getLiveMatches();
	assertEqual(liveMatches.length, 2, 'Two live matches');
	assert(liveMatches.some((m: { matchId: number }) => m.matchId === 1), 'Match 1 is live');
	assert(liveMatches.some((m: { matchId: number }) => m.matchId === 2), 'Match 2 is live');
	assert(!liveMatches.some((m: { matchId: number }) => m.matchId === 3), 'Match 3 is not live');

	const allMatches = mgr.getAllMatches();
	assertEqual(allMatches.length, 3, 'Three total matches');
}

// ============================================================
// Edge Cases
// ============================================================

console.log("\n🧪 Edge Cases");

{
	const mgr = new TournamentSpectatorManager();

	// Non-existent match
	assertEqual(mgr.getMatch(999), undefined, 'Non-existent match returns undefined');
	assertEqual(mgr.getPlayer('Nobody'), undefined, 'Non-existent player returns undefined');

	// Complete a non-live match (should be no-op)
	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.completeMatch(1, 'Alice');
	assertEqual(mgr.getMatch(1)?.status, 'pending', 'Cannot complete a pending match');

	// Player average score calculation
	mgr.registerMatch(2, 'Alice', 'Bob', 1);
	mgr.startMatch(2);
	mgr.updateScore(2, 20, 0);
	mgr.completeMatch(2, 'Alice');
	const alice = mgr.getPlayer('Alice');
	assertEqual(alice?.matchesPlayed, 1, 'Alice played 1 match');
	assertEqual(alice?.avgScore, 20, 'Alice avg score is 20');
}

// ============================================================
// Serialization Tests
// ============================================================

console.log("\n📦 Serialization Tests");

{
	const mgr = new TournamentSpectatorManager();
	mgr.registerMatch(1, 'Alice', 'Bob', 1);
	mgr.startMatch(1);
	mgr.updateScore(1, 5, 3);

	const json = mgr.toJSON();
	assert(Array.isArray(json.matches), 'JSON matches is an array');
	assert(Array.isArray(json.players), 'JSON players is an array');
	assert(Array.isArray(json.leaderboard), 'JSON leaderboard is an array');
	assertEqual((json.matches as unknown[]).length, 1, 'JSON has 1 match');
	assertEqual((json.players as unknown[]).length, 2, 'JSON has 2 players');
	assertEqual((json.leaderboard as unknown[]).length, 2, 'JSON has 2 leaderboard entries');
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
