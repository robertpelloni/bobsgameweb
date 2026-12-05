/**
 * ServerObject — base class for objects that synchronize state with the backend server.
 *
 * Ported from okgame C++ Engine/network/ServerObject.h.
 *
 * The C++ original extends EnginePart (a simple engine-reference holder) and manages
 * a synchronized initialization flag plus a request-throttle timer. The `synchronized`
 * Java/C++ keyword is a no-op in single-threaded JS, so the `_S` suffixed methods are
 * plain accessors kept for API parity with the C++/Java call sites.
 *
 * Subclasses override `sendServerRequest()` to fetch their remote state and set
 * `loadedInfoDataFromServer = true` when the response arrives. `update()` calls
 * `getLoadedFromServerSendRequestIfFalse()` which throttles requests to at most one
 * per `REQUEST_THROTTLE_MS`.
 */

/** Minimum interval between server requests (matches C++ lastCheckedInitializedTime cadence). */
const REQUEST_THROTTLE_MS = 1000;

export class ServerObject {
    /** Engine reference — kept untyped to avoid a circular dependency with the engine root. */
    protected engine: unknown = null;

    protected _initialized = false;
    protected lastTimeRequestedFromServer = 0;

    /** Non-threaded check: true once the server response has been applied. */
    protected loadedInfoDataFromServer = false;

    protected lastCheckedInitializedTime = 0;

    constructor(engine?: unknown) {
        this.engine = engine ?? null;
    }

    /** Synchronized accessor parity (no-op synchronization in single-threaded JS). */
    getInitialized_S(): boolean {
        return this._initialized;
    }

    /** Synchronized mutator parity (no-op synchronization in single-threaded JS). */
    setInitialized_S(i: boolean): void {
        this._initialized = i;
    }

    /**
     * Subclasses override to send their specific server request.
     * Base implementation is a no-op.
     */
    protected sendServerRequest(): void {
        // Subclass responsibility.
    }

    /**
     * If the server data hasn't been loaded yet, send a request (throttled to
     * REQUEST_THROTTLE_MS). Returns true if data is already loaded.
     */
    protected getLoadedFromServerSendRequestIfFalse(): boolean {
        if (this.loadedInfoDataFromServer) return true;
        const now = Date.now();
        if (now - this.lastCheckedInitializedTime >= REQUEST_THROTTLE_MS) {
            this.lastCheckedInitializedTime = now;
            this.lastTimeRequestedFromServer = now;
            this.sendServerRequest();
        }
        return false;
    }

    /** Per-frame update — drives the throttled request loop. */
    update(): void {
        this.getLoadedFromServerSendRequestIfFalse();
    }
}
