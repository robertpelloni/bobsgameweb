/**
 * DailyChallenge — deterministic date-based puzzle seed + leaderboard helpers.
 *
 * WHY: A "Daily Challenge" gives every player the SAME seeded puzzle each day (seeded
 * piece sequence), so scores land on an even, rotating competitive field. The seed is a
 * pure function of the date string, so every client derives an identical seed with NO
 * server round-trip; the server only stores/serves the `daily:YYYY-MM-DD` leaderboard.
 *
 * The seed uses an FNV-1a hash (well-distributed 32-bit) so consecutive days don't give
 * correlated piece sequences. Keep this hash STABLE — changing it would desync today's
 * puzzle from scores already on the board.
 */

/** Today's date as a stable `YYYY-MM-DD` key (UTC, so all regions share one board). */
export function todayDateStr(): string {
	return new Date().toISOString().slice(0, 10);
}

/**
 * Deterministic 32-bit seed for a given date. Same date -> same seed everywhere.
 * Accepts an explicit `YYYY-MM-DD` (for replaying/testing past days) or defaults to today.
 */
export function dailySeed(dateStr: string = todayDateStr()): number {
	let h = 0x811c9dc5; // FNV-1a offset basis
	for (let i = 0; i < dateStr.length; i++) {
		h ^= dateStr.charCodeAt(i);
		h = Math.imul(h, 0x01000193); // FNV-1a prime
	}
	return h >>> 0; // force unsigned 32-bit
}

/**
 * YYYY-MM-DD for `daysBack` days before today (0 = today, 1 = yesterday, ...). Powers the
 * daily-history browser so players can review past days' boards. Uses UTC to match todayDateStr.
 */
export function dateStrForDaysBack(daysBack: number): string {
	const d = new Date();
	d.setUTCDate(d.getUTCDate() - daysBack);
	return d.toISOString().slice(0, 10);
}

/** Human-readable label for the challenge card, e.g. "Daily Challenge — Dec 8". */
export function dailyLabel(dateStr: string = todayDateStr()): string {
	const [, m, d] = dateStr.split("-");
	const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
		"Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
	return `Daily Challenge — ${months[parseInt(m, 10) - 1]} ${parseInt(d, 10)}`;
}

/** Shape of one daily-leaderboard entry (mirrors the server's `daily:YYYY-MM-DD` rows). */
export interface DailyEntry {
	name: string;
	score: number;
	lines: number;
	timestamp: number;
}

// ── Server API helpers (the daily board is persisted server-side in `daily:YYYY-MM-DD`) ──
// WHY: the seed above is computed client-side (no round-trip), but the leaderboard must be
// shared across players, so it lives on the game server and is fetched/submitted over HTTP.
import { SERVER_URL } from './Config';

/**
 * Fetch today's (or a given date's) Daily Challenge leaderboard. Returns [] on any network
 * failure so the UI degrades to an empty board rather than throwing mid-render.
 */
export async function fetchDailyLeaderboard(dateStr: string = todayDateStr()): Promise<DailyEntry[]> {
	try {
		const res = await fetch(`${SERVER_URL}/daily/highscores?date=${encodeURIComponent(dateStr)}`);
		const data = await res.json();
		return (data.entries ?? []) as DailyEntry[];
	} catch {
		return [];
	}
}

/**
 * Submit a Daily Challenge score. Returns the 1-based rank on the board (0 on failure).
 * Fire-and-forget friendly: callers may ignore the result and just log it.
 */
export async function submitDailyScore(
	name: string, score: number, lines: number, dateStr: string = todayDateStr(),
): Promise<number> {
	try {
		const res = await fetch(`${SERVER_URL}/daily/highscores`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name, score, lines, date: dateStr }),
		});
		const data = await res.json();
		return data.rank ?? 0;
	} catch {
		return 0;
	}
}
