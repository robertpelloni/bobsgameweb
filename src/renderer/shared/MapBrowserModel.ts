/**
 * MapBrowserModel — pure, testable state + logic for the WorldScene map browser.
 *
 * WHY THIS EXISTS: the map browser's filter/favorites/recents/view logic was
 * inlined in WorldScene (a PixiJS scene) and therefore untestable in isolation.
 * It also hid a real P1 (fixed in v3.1.22): the type-ahead filter's key set
 * (`a-z0-9`) collided with action keys (C/F/V/W/S/Z) because `InputManager
 * .isKeyPressed` CONSUMES a key on read — a later letter-reading filter was
 * starved whenever an earlier handler read the same letter. By extracting the
 * pure logic here and keeping key routing in WorldScene, the *filter semantics*
 * become unit-testable (search, view modes, favorites, recents, persistence),
 * and the key-disjointness contract is enforced by construction (all action keys
 * are non-alphanumeric — see FILTER_KEYS and WorldScene's input handler).
 *
 * This module has NO PixiJS, NO DOM, NO localStorage imports. Storage is
 * injected via the tiny MapBrowserStorage interface so tests can use an
 * in-memory stub and production can use localStorage.
 */

/** View mode: which candidate pool the browser shows before the text filter. */
export type MapBrowserView = "all" | "favorites" | "recent";

/**
 * The exact keys the type-ahead filter reads. These are the filter's EXCLUSIVE
 * keys: every map-browser action (travel/start/favorite/view/nav) must use a
 * NON-alphanumeric key (Enter, Home, Space, Tab, arrows, PgUp/PgDn, Esc,
 * Backspace) so no action handler can consume a letter before the filter reads
 * it. This is the v3.1.22 fix expressed as a single source of truth.
 */
export const MAP_BROWSER_FILTER_KEYS: readonly string[] =
	"abcdefghijklmnopqrstuvwxyz0123456789".split("");

/** Non-alphanumeric keys used for map-browser actions (documentation + asserts). */
export const MAP_BROWSER_ACTION_KEYS: readonly string[] = [
	"Enter", // travel
	"Home", // set start map
	" ", // Space — toggle favorite
	"Tab", // cycle view
	"Escape", // close
	"Backspace", // clear filter char
	"ArrowUp",
	"ArrowDown",
	"PageUp",
	"PageDown",
];

/**
 * Minimal storage contract (localStorage-compatible subset). Injected so the
 * model is pure and testable; production passes `window.localStorage`.
 */
export interface MapBrowserStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

/** In-memory storage stub for tests / non-browser environments. */
export class MemoryMapBrowserStorage implements MapBrowserStorage {
	private store = new Map<string, string>();
	getItem(key: string): string | null {
		return this.store.has(key) ? this.store.get(key)! : null;
	}
	setItem(key: string, value: string): void {
		this.store.set(key, value);
	}
}

const FAV_KEY = "bobsgame_map_favs";
const RECENT_KEY = "bobsgame_map_recent";
const RECENT_CAP = 20;

/** Callback when a map is toggled as favorite (WorldScene plays a sound). */
export type FavoriteToggledListener = (mapName: string, nowFavorite: boolean) => void;

/**
 * Pure state machine for the map browser. WorldScene owns rendering + key
 * routing; this owns filter semantics, view modes, favorites, recents, and
 * their persistence.
 */
export class MapBrowserModel {
	private allNames: string[] = [];
	private favorites: string[] = [];
	private recent: string[] = [];
	private view: MapBrowserView = "all";
	private filter = "";

	constructor(
		private readonly storage: MapBrowserStorage = new MemoryMapBrowserStorage(),
		private readonly onFavoriteToggled?: FavoriteToggledListener,
	) {}

	/** Reset to the initial open state: full list, "all" view, empty filter. */
	open(allNames: string[]): void {
		this.allNames = [...allNames];
		this.view = "all";
		this.filter = "";
		this.loadPrefs();
	}

	// ---- Filter (type-ahead) ----

	/**
	 * Append a typed character to the filter. Callers must only pass characters
	 * from MAP_BROWSER_FILTER_KEYS (letters/digits) — this is where the v3.1.22
	 * invariant lives: filtering is the ONLY thing that consumes alphanumeric
	 * input.
	 */
	appendFilter(ch: string): void {
		if (!MAP_BROWSER_FILTER_KEYS.includes(ch.toLowerCase())) return;
		this.filter += ch;
	}

	/** Remove the last filter character (Backspace). */
	backspaceFilter(): void {
		this.filter = this.filter.slice(0, -1);
	}

	/** Current filter string (empty = show whole candidate pool). */
	getFilter(): string {
		return this.filter;
	}

	// ---- View mode ----

	/** Cycle All -> Favorites -> Recent -> All. Returns the new view. */
	cycleView(): MapBrowserView {
		this.view =
			this.view === "all" ? "favorites" : this.view === "favorites" ? "recent" : "all";
		return this.view;
	}

	getView(): MapBrowserView {
		return this.view;
	}

	setView(v: MapBrowserView): void {
		this.view = v;
	}

	// ---- Query ----

	/**
	 * The filtered list to display. View mode narrows the candidate pool first,
	 * then the type-ahead filter applies (case-insensitive substring match).
	 *
	 * "all"      -> every known map
	 * "favorites"-> only maps the player favorited (still in the known set)
	 * "recent"   -> recently-visited maps, in most-recent-first order, dropped
	 *               if no longer in the known set
	 */
	getFiltered(): string[] {
		let pool: string[];
		if (this.view === "favorites") {
			pool = this.allNames.filter((n) => this.favorites.includes(n));
		} else if (this.view === "recent") {
			pool = this.recent.filter((n) => this.allNames.includes(n));
		} else {
			pool = this.allNames;
		}
		if (!this.filter) return pool;
		const q = this.filter.toLowerCase();
		return pool.filter((n) => n.toLowerCase().includes(q));
	}

	// ---- Favorites ----

	/** Toggle favorite state. Returns true if now favorited. */
	toggleFavorite(mapName: string): boolean {
		const i = this.favorites.indexOf(mapName);
		let nowFavorite: boolean;
		if (i >= 0) {
			this.favorites.splice(i, 1);
			nowFavorite = false;
		} else {
			this.favorites.unshift(mapName);
			nowFavorite = true;
		}
		this.storage.setItem(FAV_KEY, JSON.stringify(this.favorites));
		this.onFavoriteToggled?.(mapName, nowFavorite);
		return nowFavorite;
	}

	isFavorite(mapName: string): boolean {
		return this.favorites.includes(mapName);
	}

	getFavorites(): string[] {
		return [...this.favorites];
	}

	// ---- Recents ----

	/** Record a visit: move mapName to front, de-duplicated, capped at RECENT_CAP. */
	pushRecent(mapName: string): void {
		this.recent = [mapName, ...this.recent.filter((n) => n !== mapName)].slice(
			0,
			RECENT_CAP,
		);
		this.storage.setItem(RECENT_KEY, JSON.stringify(this.recent));
	}

	getRecent(): string[] {
		return [...this.recent];
	}

	// ---- Persistence ----

	/** Load favorites + recents from storage (called on open). */
	private loadPrefs(): void {
		this.favorites = this.parseList(this.storage.getItem(FAV_KEY));
		this.recent = this.parseList(this.storage.getItem(RECENT_KEY));
	}

	/**
	 * Parse a JSON string array, tolerating corruption (returns [] on any error).
	 * WHY defensive: localStorage can hold malformed data from older versions or
	 * manual edits; a bad value must never crash the browser open path.
	 */
	private parseList(raw: string | null): string[] {
		if (!raw) return [];
		try {
			const parsed = JSON.parse(raw);
			return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
		} catch {
			return [];
		}
	}
}
