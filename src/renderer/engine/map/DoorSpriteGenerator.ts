/**
 * DoorSpriteGenerator — Procedurally generates pixel-art door sprite textures
 * at runtime and registers them into the SpriteAtlas.
 *
 * WHY: The legacy bobsgame online server hosted DoorUp and DoorDown sprite PNGs
 * that were never committed to any repo. Rather than shipping placeholder
 * rectangles, this module draws each door variant as a 32x48 pixel-art texture
 * using a Canvas 2D context, then registers it as a SpriteAtlasEntry so the
 * standard `getFrame()` / `createAnimatedSpriteWithFallback()` code paths work
 * identically to atlas-hosted sprites.
 *
 * Each door variant has distinct panel/trim/knob colors and optional window
 * panes matching the legacy naming convention:
 *   DoorDownBrownGoldKnob, DoorUpBrownGoldKnob, DoorDownGraySilverKnob, etc.
 */
import { Texture } from "pixi.js";
import type { SpriteAtlas, SpriteAtlasEntry } from "./SpriteAtlas";

/** Color scheme for one door variant */
interface DoorPalette {
	panel: number;      // main door panel fill
	panelDark: number;  // shadow / border around panel
	trim: number;       // door frame / trim
	knob: number;       // door knob / handle
	window: number | null; // window pane color (null = no window)
}

const DOOR_W = 32;
const DOOR_H = 48;

/**
 * All 10 door variants referenced by `src/shared/doors.json`.
 * Colors match the legacy naming: Brown/Gold, Gray/Silver, DarkBrown/Gold,
 * White/Window/Kitchen/Silver, White/FrontDoor, Wooden/Shed/Cutout.
 */
const DOOR_PALETTES: Record<string, DoorPalette> = {
	DoorDownBrownGoldKnob:       { panel: 0x8b5a2b, panelDark: 0x5c3a1e, trim: 0xd4af37, knob: 0xffd700, window: null },
	DoorUpBrownGoldKnob:         { panel: 0x8b5a2b, panelDark: 0x5c3a1e, trim: 0xd4af37, knob: 0xffd700, window: null },
	DoorLeftBrownGoldKnob:       { panel: 0x8b5a2b, panelDark: 0x5c3a1e, trim: 0xd4af37, knob: 0xffd700, window: null },
	DoorRightBrownGoldKnob:      { panel: 0x8b5a2b, panelDark: 0x5c3a1e, trim: 0xd4af37, knob: 0xffd700, window: null },
	DoorDownGraySilverKnob:      { panel: 0x7a8288, panelDark: 0x4a5258, trim: 0xc0c8d0, knob: 0xe0e8f0, window: null },
	DoorUpGraySilverKnob:        { panel: 0x7a8288, panelDark: 0x4a5258, trim: 0xc0c8d0, knob: 0xe0e8f0, window: null },
	DoorDownDarkBrownGoldKnob:   { panel: 0x4a2c12, panelDark: 0x2a1808, trim: 0xb8960c, knob: 0xffd700, window: null },
	DoorUpWhiteWindowKitchenSilverKnob: { panel: 0xe8e0d0, panelDark: 0xb0a890, trim: 0xf0f0f0, knob: 0xc0c8d0, window: 0x88ccee },
	DoorDownWhiteFrontDoor:      { panel: 0xf0ece4, panelDark: 0xb8b0a0, trim: 0xd8d0c0, knob: 0xd4af37, window: 0x88ccee },
	DoorDownWoodenShedDoorCutout:{ panel: 0xa0784c, panelDark: 0x6a4c28, trim: 0x806038, knob: 0x808080, window: null },
};

function colorToRGB(c: number): string {
	return `#${c.toString(16).padStart(6, "0")}`;
}

/**
 * Draw one door frame as a 32x48 pixel-art canvas.
 * Layout: outer trim frame (2px) → panel fill (4 inset) → optional window (top half)
 * → two panel lines (vertical cross) → knob (right side, mid-height).
 */
function drawDoorFrame(palette: DoorPalette): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.width = DOOR_W;
	canvas.height = DOOR_H;
	const ctx = canvas.getContext("2d")!;

	// Transparent background
	ctx.clearRect(0, 0, DOOR_W, DOOR_H);

	// Outer trim frame
	ctx.fillStyle = colorToRGB(palette.trim);
	ctx.fillRect(0, 0, DOOR_W, DOOR_H);

	// Door panel (inset by 2px on each side)
	const px = 2, py = 2, pw = DOOR_W - 4, ph = DOOR_H - 4;
	ctx.fillStyle = colorToRGB(palette.panel);
	ctx.fillRect(px, py, pw, ph);

	// Dark border around the panel edge
	ctx.fillStyle = colorToRGB(palette.panelDark);
	ctx.fillRect(px, py, pw, 2);                // top edge
	ctx.fillRect(px, py + ph - 2, pw, 2);       // bottom edge
	ctx.fillRect(px, py, 2, ph);                // left edge
	ctx.fillRect(px + pw - 2, py, 2, ph);       // right edge

	// Window pane (top half) for window variants
	if (palette.window !== null) {
		const wx = px + 5, wy = py + 5, ww = pw - 10, wh = Math.floor(ph * 0.4);
		ctx.fillStyle = colorToRGB(palette.window);
		ctx.fillRect(wx, wy, ww, wh);
		// Window cross bars
		ctx.fillStyle = colorToRGB(palette.trim);
		ctx.fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);   // vertical bar
		ctx.fillRect(wx, wy + Math.floor(wh / 2) - 1, ww, 2);   // horizontal bar
		// Window frame
		ctx.fillStyle = colorToRGB(palette.panelDark);
		ctx.fillRect(wx, wy, ww, 1);
		ctx.fillRect(wx, wy + wh - 1, ww, 1);
		ctx.fillRect(wx, wy, 1, wh);
		ctx.fillRect(wx + ww - 1, wy, 1, wh);
	}

	// Panel cross lines (door planks)
	ctx.fillStyle = colorToRGB(palette.panelDark);
	ctx.fillRect(px + Math.floor(pw / 2) - 1, py + 2, 2, ph - 4);  // vertical center line
	ctx.fillRect(px + 2, py + Math.floor(ph / 2) - 1, pw - 4, 2);  // horizontal center line

	// Door knob (right side, at ~55% height)
	const kx = px + pw - 8, ky = py + Math.floor(ph * 0.55);
	ctx.fillStyle = colorToRGB(palette.knob);
	ctx.fillRect(kx, ky, 4, 4);
	// Knob highlight
	ctx.fillStyle = "#ffffff44";
	ctx.fillRect(kx, ky, 2, 2);
	// Knob plate
	ctx.fillStyle = colorToRGB(palette.panelDark);
	ctx.fillRect(kx - 1, ky - 1, 6, 1);
	ctx.fillRect(kx - 1, ky + 4, 6, 1);
	ctx.fillRect(kx - 1, ky - 1, 1, 6);
	ctx.fillRect(kx + 4, ky - 1, 1, 6);

	return canvas;
}

/**
 * Register all known door variants into a SpriteAtlas.
 * Call this AFTER `spriteAtlas.load()` completes.
 *
 * Each variant gets 2 frames (Closed, Open) so `createAnimatedSpriteWithFallback`
 * with ["Down","Closed","Idle"] or ["Up","Closed","Idle"] resolves to a valid
 * AnimatedSprite instead of falling through to the procedural Graphics fallback.
 */
export function registerDoorSprites(spriteAtlas: SpriteAtlas): void {
	// SAFETY: SpriteAtlas stores `entries`, `frameCache`, and `animations` as
	// private fields on the class. We widen to `unknown` then narrow to the
	// exact structural shape of those three fields so we can write into them
	// without adding public mutation API to SpriteAtlas. The invariant is that
	// SpriteAtlas always initializes all three as Maps in its constructor/
	// load() — they are never null or a different type at runtime.
	const atlas = spriteAtlas as unknown as {
		entries: Map<string, SpriteAtlasEntry>;
		frameCache: Map<string, Texture>;
		animations: Map<string, Map<string, { name: string; frameStart: number; numFrames: number }>>;
	};

	let registered = 0;
	for (const [name, palette] of Object.entries(DOOR_PALETTES)) {
		if (atlas.entries.has(name)) continue; // already in atlas

		// Generate 2 frames: closed (door shut) and open (door swung, darker shade)
		const closedCanvas = drawDoorFrame(palette);
		const openCanvas = drawDoorFrame(palette);
		// Darken the "open" frame slightly to distinguish it
		{
			const ctx = openCanvas.getContext("2d")!;
			ctx.fillStyle = "rgba(0,0,0,0.25)";
			ctx.fillRect(0, 0, DOOR_W, DOOR_H);
		}

		const closedTex = Texture.from(closedCanvas);
		const openTex = Texture.from(openCanvas);

		// Register the entry (both frames side by side in a synthetic layout)
		const entry: SpriteAtlasEntry = {
			name,
			x: 0,
			y: 0,
			frameWidth: DOOR_W,
			frameHeight: DOOR_H,
			frames: 2,
			atlasFrames: 2,
		};
		atlas.entries.set(name, entry);

		// Pre-populate frame cache with our canvas textures
		atlas.frameCache.set(`${name}_0`, closedTex);
		atlas.frameCache.set(`${name}_1`, openTex);

		// Register animation sequences matching the legacy naming convention
		const animMap = new Map<string, { name: string; frameStart: number; numFrames: number }>();
		// "Down" / "Up" / "Left" / "Right" / "Closed" / "Idle" → frame 0 (closed)
		animMap.set("Down",   { name: "Down",   frameStart: 0, numFrames: 2 });
		animMap.set("Up",     { name: "Up",     frameStart: 0, numFrames: 2 });
		animMap.set("Left",   { name: "Left",   frameStart: 0, numFrames: 2 });
		animMap.set("Right",  { name: "Right",  frameStart: 0, numFrames: 2 });
		animMap.set("Closed", { name: "Closed", frameStart: 0, numFrames: 1 });
		animMap.set("Idle",   { name: "Idle",   frameStart: 0, numFrames: 1 });
		atlas.animations.set(name, animMap);

		registered++;
	}

	if (registered > 0) {
		console.log(`[DoorSpriteGenerator] Registered ${registered} procedural door sprite variants.`);
	}
}
