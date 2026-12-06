/**
 * Unit tests for ReplayScrubber & GhostRacePlayer — IDEAS.md #9.
 *
 * Run with: npx tsx src/__tests__/replay-scrubber.test.ts
 */

import {
    ReplayRecorder,
    ReplayScrubber,
    GhostRacePlayer,
    type ReplayData,
} from '../shared/puzzle/Replay';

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

// Helper: create a replay with 100 frames
function makeTestReplay(): ReplayData {
    const frames = [];
    for (let i = 0; i < 100; i++) {
        frames.push({ tick: i, inputs: i % 2 === 0 ? 1 : 2 });
    }
    return {
        version: '3.0.93',
        gameTypeUUID: 'test-uuid',
        seed: 42,
        frames,
        playerName: 'Tester',
        score: 5000,
        lines: 40,
        time: 100,
    };
}

// ============================================================
// ReplayScrubber Tests
// ============================================================

console.log("\n⏱️ ReplayScrubber Tests");

{
    const scrubber = new ReplayScrubber();
    const data = makeTestReplay();
    scrubber.load(data);

    assertEqual(scrubber.getTotalTicks(), 99, 'Total ticks is 100');
    assertEqual(scrubber.getCurrentTick(), 0, 'Playhead starts at 0');
    assertEqual(scrubber.getProgress(), 0, 'Progress starts at 0');
    assert(!scrubber.getIsPlaying(), 'Not playing initially');

    // Seek
    scrubber.seek(50);
    assertEqual(scrubber.getCurrentTick(), 50, 'Seek to tick 50');
    assertEqual(scrubber.getProgress(), 50/99, 'Progress is 0.5 at tick 50');

    // Seek clamping
    scrubber.seek(9999);
    assertEqual(scrubber.getCurrentTick(), 99, 'Seek clamps to total ticks');
    scrubber.seek(-5);
    assertEqual(scrubber.getCurrentTick(), 0, 'Seek clamps to 0');

    // Fraction seek
    scrubber.seekFraction(0.25);
    assertEqual(scrubber.getCurrentTick(), 25, 'SeekFraction(0.25) → tick 25');

    // Step forward/backward
    scrubber.seek(50);
    scrubber.stepForward();
    assertEqual(scrubber.getCurrentTick(), 51, 'Step forward → tick 51');
    scrubber.stepBackward();
    assertEqual(scrubber.getCurrentTick(), 50, 'Step backward → tick 50');
    scrubber.stepBackward();
    assertEqual(scrubber.getCurrentTick(), 49, 'Step backward again → tick 49');
}

// ============================================================
// ReplayScrubber Playback Tests
// ============================================================

console.log("\n▶️ ReplayScrubber Playback Tests");

{
    const scrubber = new ReplayScrubber();
    scrubber.load(makeTestReplay());

    scrubber.seek(0);
    scrubber.play();
    assert(scrubber.getIsPlaying(), 'Playing after play()');

    scrubber.tick();
    assertEqual(scrubber.getCurrentTick(), 1, 'Tick advances to 1');
    scrubber.tick();
    assertEqual(scrubber.getCurrentTick(), 2, 'Tick advances to 2');

    scrubber.pause();
    assert(!scrubber.getIsPlaying(), 'Paused after pause()');
    scrubber.tick();
    assertEqual(scrubber.getCurrentTick(), 2, 'Tick does not advance when paused');

    // Play to end
    scrubber.play();
    while (scrubber.tick()) { /* advance to end */ }
    assert(!scrubber.getIsPlaying(), 'Auto-pauses at end');
    assertEqual(scrubber.getCurrentTick(), 99, 'Playhead at end');
}

// ============================================================
// ReplayScrubber Callback Tests
// ============================================================

console.log("\n📞 ReplayScrubber Callback Tests");

{
    const scrubber = new ReplayScrubber();
    scrubber.load(makeTestReplay());

    let tickChanges = 0;
    scrubber.onTickChange = () => { tickChanges++; };

    scrubber.seek(50);
    scrubber.stepForward();
    scrubber.stepBackward();
    assertEqual(tickChanges, 3, 'onTickChange fired 3 times');
}

// ============================================================
// ReplayScrubber Input Queries
// ============================================================

console.log("\n🎮 ReplayScrubber Input Queries");

{
    const scrubber = new ReplayScrubber();
    scrubber.load(makeTestReplay());

    scrubber.seek(0);
    assertEqual(scrubber.getInputAtPlayhead(), 1, 'Input at tick 0 is 1 (even frame)');

    scrubber.seek(1);
    assertEqual(scrubber.getInputAtPlayhead(), 2, 'Input at tick 1 is 2 (odd frame)');

    scrubber.seek(50);
    assertEqual(scrubber.getInputAtPlayhead(), 1, 'Input at tick 50 is 1 (even frame)');
}

// ============================================================
// ReplayScrubber Takeover Tests
// ============================================================

console.log("\n✋ ReplayScrubber Takeover Tests");

{
    const scrubber = new ReplayScrubber();
    scrubber.load(makeTestReplay());

    scrubber.seek(50);
    const takeover = scrubber.takeoverFromPlayhead();
    assert(takeover !== null, 'Takeover produces replay data');
    assertEqual(takeover?.frames.length, 51, 'Takeover has frames 0-50 (51 frames)');
    assertEqual(takeover?.score, 0, 'Takeover resets score to 0');
    assertEqual(takeover?.lines, 0, 'Takeover resets lines to 0');
}

// ============================================================
// GhostRacePlayer Tests
// ============================================================

console.log("\n👻 GhostRacePlayer Tests");

{
    const ghost = new GhostRacePlayer();
    const replayJSON = JSON.stringify(makeTestReplay());

    const loaded = ghost.load(replayJSON);
    assert(loaded, 'Ghost loads replay JSON');
    assertEqual(ghost.getGhostName(), 'Tester', 'Ghost name is Tester');
    assertEqual(ghost.getGhostTargetLines(), 40, 'Ghost target lines is 40');
    assertEqual(ghost.getGhostFinalScore(), 5000, 'Ghost final score is 5000');
    assertEqual(ghost.getGhostTotalTime(), 100, 'Ghost total time is 100');
    assert(!ghost.isGhostFinished(), 'Ghost not finished initially');

    // Tick ghost
    ghost.tick();
    assertEqual(ghost.getGhostLines(), 0, 'Ghost lines 0 after 1 tick');
    for (let i = 0; i < 50; i++) ghost.tick();
    assert(ghost.getGhostLines() > 0, 'Ghost lines > 0 after 51 ticks');

    // Win conditions
    assert(ghost.hasPlayerWon(41, 200), 'Player wins with more lines');
    assert(ghost.hasPlayerWon(40, 50), 'Player wins with same lines, less time');
    assert(!ghost.hasPlayerWon(30, 50), 'Player loses with fewer lines');
}

// ============================================================
// GhostRacePlayer Edge Cases
// ============================================================

console.log("\n🧪 GhostRacePlayer Edge Cases");

{
    const ghost = new GhostRacePlayer();

    // Unloaded ghost
    assertEqual(ghost.getGhostName(), 'Ghost', 'Default ghost name is Ghost');
    assertEqual(ghost.getGhostLines(), 0, 'Default ghost lines is 0');
    assertEqual(ghost.getGhostTargetLines(), 0, 'Default target lines is 0');
    assert(ghost.hasPlayerWon(1, 1), 'Player wins against unloaded ghost');

    // Invalid JSON
    const loaded = ghost.load('not-valid-json');
    assert(!loaded, 'Invalid JSON returns false');
}

// ============================================================
// ReplayRecorder Integration Tests
// ============================================================

console.log("\n📹 ReplayRecorder Integration Tests");

{
    const recorder = new ReplayRecorder();
    recorder.recordFrame(0, 1);
    recorder.recordFrame(5, 2); // Only records on change
    recorder.recordFrame(6, 2); // Duplicate mask, skipped
    recorder.recordFrame(10, 3);

    const frames = recorder.getFrames();
    assertEqual(frames.length, 3, 'Recorder stores 3 frames (deduped)');
    assertEqual(frames[0].tick, 0, 'First frame at tick 0');
    assertEqual(frames[2].tick, 10, 'Last frame at tick 10');

    const json = recorder.exportJSON({ gameTypeUUID: 'test', seed: 1, score: 100, lines: 5, time: 50 });
    const parsed = JSON.parse(json);
    assertEqual(parsed.frames.length, 3, 'Exported JSON has 3 frames');
    assertEqual(parsed.score, 100, 'Exported JSON has score 100');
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
