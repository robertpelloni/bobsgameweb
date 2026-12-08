import { test, expect } from '@playwright/test';

/**
 * Cloud latency-reconciliation suite (ROADMAP Phase 6 — the last open item).
 *
 * WHY: The game runs against live Hetzner Cloud (`ws.bobsgame.com`). Latency
 * regressions (a slow endpoint, a hung Socket.io handshake, TLS bloat) degrade
 * gameplay invisibly — the UI still "works" but multiplayer feels wrong. This
 * suite establishes a **latency budget** and fails when live round-trips exceed
 * it, so a deployment that makes the backend sluggish is caught before players
 * feel it.
 *
 * It reconciles TWO transport paths against the same budget:
 *   1. REST round-trip (HTTP GET /healthz + /api/status) — the baseline.
 *   2. Socket.io WebSocket handshake + ping/pong round-trip — the realtime path
 *      that actually carries multiplayer frames.
 *
 * Budgets are deliberately generous (they measure the network + server, not
 * local perf) but tight enough to catch a real regression: a healthy Hetzner
 * RTT is ~150-350ms from here; we allow 2000ms for cold TLS and 800ms warm.
 *
 * SAFETY: Read-only. Hits health/status endpoints and opens one short-lived
 * Socket.io connection, then disconnects. No account writes, no game state, no
 * billing. A connection opened per test is closed in a finally block.
 */

const BASE = process.env.WS_BASE ?? 'https://ws.bobsgame.com';

/** Latency budgets (ms). Generous enough for cold TLS, tight enough to catch regressions. */
const BUDGET = {
  coldRestMs: 3000, // first TLS handshake + response
  warmRestMs: 800, // subsequent keep-alive round-trips
  wsHandshakeMs: 4000, // Socket.io connect (HTTP upgrade + engine.io open)
  wsPingMs: 1000, // app-level ping/pong round-trip once connected
};

/** Median helper — robust to a single slow outlier. */
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

test.describe('Cloud latency reconciliation — ws.bobsgame.com', () => {
  test('REST /healthz round-trips within budget (cold + warm)', async ({ request }) => {
    // Cold: first request carries the TLS handshake cost.
    const coldStart = Date.now();
    const coldRes = await request.get(`${BASE}/healthz`);
    const coldMs = Date.now() - coldStart;
    expect(coldRes.status(), '/healthz should be HTTP 200').toBe(200);
    expect(
      coldMs,
      `Cold /healthz round-trip ${coldMs}ms exceeds budget ${BUDGET.coldRestMs}ms`,
    ).toBeLessThan(BUDGET.coldRestMs);

    // Warm: N keep-alive round-trips; assert the MEDIAN stays in budget so one
    // transient spike doesn't flake the suite.
    const warmSamples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = Date.now();
      const r = await request.get(`${BASE}/healthz`);
      warmSamples.push(Date.now() - t0);
      expect(r.status()).toBe(200);
    }
    const med = median(warmSamples);
    console.log(
      `[latency] /healthz cold=${coldMs}ms warmMedian=${med}ms samples=${warmSamples.join(',')}`,
    );
    expect(
      med,
      `Warm /healthz median ${med}ms exceeds budget ${BUDGET.warmRestMs}ms (samples: ${warmSamples.join(',')})`,
    ).toBeLessThan(BUDGET.warmRestMs);
  });

  test('REST /api/status round-trips within budget', async ({ request }) => {
    const samples: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = Date.now();
      const r = await request.get(`${BASE}/api/status`);
      samples.push(Date.now() - t0);
      expect(r.status(), '/api/status should be HTTP 200').toBe(200);
    }
    const med = median(samples);
    console.log(`[latency] /api/status median=${med}ms samples=${samples.join(',')}`);
    expect(
      med,
      `/api/status median ${med}ms exceeds budget ${BUDGET.warmRestMs}ms`,
    ).toBeLessThan(BUDGET.warmRestMs);
  });

  test('Socket.io handshake + ping/pong round-trip within budget', async () => {
    // socket.io-client is ESM; import at test scope (Playwright transpiles).
    const { io } = await import('socket.io-client');

    let socket: import('socket.io-client').Socket | null = null;
    try {
      // Measure the full handshake: DNS + TLS + HTTP upgrade + engine.io open.
      const t0 = Date.now();
      socket = io(BASE, {
        transports: ['websocket'],
        timeout: BUDGET.wsHandshakeMs,
        reconnection: false,
      });

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Socket.io connect timed out (${BUDGET.wsHandshakeMs}ms)`)),
          BUDGET.wsHandshakeMs,
        );
        socket!.on('connect', () => {
          clearTimeout(timer);
          resolve();
        });
        socket!.on('connect_error', (err: Error) => {
          clearTimeout(timer);
          reject(err);
        });
      });
      const handshakeMs = Date.now() - t0;
      expect(
        handshakeMs,
        `Socket.io handshake ${handshakeMs}ms exceeds budget ${BUDGET.wsHandshakeMs}ms`,
      ).toBeLessThan(BUDGET.wsHandshakeMs);

      // App-level round-trip over the live socket: measure a REAL request/response
      // the gameplay path uses — emit `listRooms`, time until the `roomList` reply.
      // (A synthetic `ping` ack is not reliable: the server relies on engine.io's
      // transport heartbeat and has no app-level `ping` handler to ack.)
      const pingT0 = Date.now();
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Room-list round-trip timed out (${BUDGET.wsPingMs}ms)`)),
          BUDGET.wsPingMs,
        );
        socket!.once('roomList', () => {
          clearTimeout(timer);
          resolve();
        });
        socket!.emit('listRooms');
      });
      const pingMs = Date.now() - pingT0;
      console.log(`[latency] socket.io handshake=${handshakeMs}ms roomList-rtt=${pingMs}ms`);
      expect(
        pingMs,
        `Socket.io roomList round-trip ${pingMs}ms exceeds budget ${BUDGET.wsPingMs}ms`,
      ).toBeLessThan(BUDGET.wsPingMs);
    } finally {
      socket?.disconnect();
    }
  });
});
