/**
 * GraphicsPreference — single source for the Hardware Renderer (WebGPU) user preference.
 *
 * The Settings "Hardware Renderer" toggle writes `prefer-webgpu` to localStorage.
 * Consumers (LightingSystem deferred path, Pixi/Weather/Particles boot) must read that
 * same key so one switch drives every WebGPU vs WebGL2 decision.
 *
 * Syntax note: avoid `?.` / `??` here — the Node `tsx` test runner used by
 * `scripts/run-tests.mjs` cannot parse 2021-targeted optional chaining/nullish output
 * on this toolchain (same constraint as `UIVariants.ts`).
 */

const STORAGE_KEY = 'prefer-webgpu';

/** True unless the user explicitly forced WebGL2 (`prefer-webgpu === "false"`). */
export function readPreferWebGPU(): boolean {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw !== 'false';
	} catch {
		return true;
	}
}

/** Persist the Hardware Renderer preference (true = prefer WebGPU). */
export function writePreferWebGPU(enabled: boolean): void {
	try {
		localStorage.setItem(STORAGE_KEY, String(enabled));
	} catch {
		/* storage unavailable — preference stays at default for this session */
	}
}

export type LightingBackend = 'webgpu' | 'radial';

/**
 * Decide which lighting backend to run.
 * `preferWebGPU` comes from settings; `webgpuAvailable` is a capability probe;
 * `webgpuInitOk` is the async init result of the WGSL path.
 */
export function resolveLightingBackend(
	preferWebGPU: boolean,
	webgpuAvailable: boolean,
	webgpuInitOk: boolean
): LightingBackend {
	if (!preferWebGPU) return 'radial';
	if (!webgpuAvailable) return 'radial';
	if (!webgpuInitOk) return 'radial';
	return 'webgpu';
}

export const GraphicsPreference = {
	STORAGE_KEY,
	readPreferWebGPU,
	writePreferWebGPU,
	resolveLightingBackend,
};
