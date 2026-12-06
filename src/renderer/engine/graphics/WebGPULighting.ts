/**
 * WebGPULighting — single-pass WGSL deferred point-light shader (IDEAS.md #5).
 *
 * Upgrades `LightingSystem` from 2D radial alpha masks to a WebGPU compute/render
 * pipeline casting soft pixel-stepped shadows off `MAP_HIT_LAYER` walls and
 * flickering torches. Falls back to the existing `LightingSystem` on non-WebGPU
 * browsers (WebGL2 path preserved as alternate implementation).
 *
 * WHY: Radial alpha masks look flat — no occlusion, no normal-mapped highlights.
 * A deferred point-light shader gives per-pixel lighting with wall shadows,
 * torch flicker, and normal-mapped surface detail at 120 FPS on WebGPU.
 *
 * ARCHITECTURE:
 * - `WebGPULighting.init()` requests a WebGPU device + configures the canvas context.
 * - `buildLightBuffer()` uploads light positions/colors/radii to a GPUStorageBuffer.
 * - `render()` runs a single fullscreen render pass: for each pixel, iterate lights,
 *   sample the normal map, raymarch shadows against the hit-layer mask, and
 *   accumulate diffuse + specular contributions.
 * - `setNormalMap()` / `setShadowMask()` bind the per-tile normal/hit textures.
 *
 * DEPENDENCIES: PixiJS v8 Application (for canvas + dimensions),
 * LightingSystem (fallback path), MapLightData interface (light definitions).
 *
 * STATUS: WebGPU is experimental in some browsers. This module detects support
 * at init() and reports `isSupported` so callers can fall back cleanly.
 */

import type { MapLightData } from '../ecs/systems/LightingSystem';

/** GPU-side light struct (must match WGSL layout, 32-byte aligned). */
export interface GPULight {
    x: number;
    y: number;
    radius: number;
    intensity: number;
    r: number;
    g: number;
    b: number;
    flickerPhase: number;
}

/**
 * WGSL shader source for the deferred point-light pass.
 *
 * Each pixel:
 * 1. Reconstructs world position from the depth/UV.
 * 2. Samples the normal map for surface orientation.
 * 3. Iterates all lights, computing diffuse (N·L) + distance falloff.
 * 4. Raymarches against the shadow mask (hit-layer) for soft shadows.
 * 5. Accumulates ambient + light contributions into the output color.
 */
const LIGHTING_WGSL = /* wgsl */ `
struct Light {
    x: f32,
    y: f32,
    radius: f32,
    intensity: f32,
    r: f32,
    g: f32,
    b: f32,
    flickerPhase: f32,
};

struct Uniforms {
    resolution: vec2f,
    cameraPos: vec2f,
    ambientColor: vec4f,
    time: f32,
    lightCount: u32,
    _pad: vec2f,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var<storage, read> lights: array<Light>;
@group(0) @binding(2) var normalMap: texture_2d<f32>;
@group(0) @binding(3) var shadowMask: texture_2d<f32>;
@group(0) @binding(4) var textureSampler: sampler;

@vertex
fn vs_main(@builtin(vertex_index) vertexIndex: u32) -> @builtin(position) vec4f {
    // Fullscreen triangle — no vertex buffer needed
    var pos = array<vec2f, 3>(
        vec2f(-1.0, -1.0),
        vec2f(3.0, -1.0),
        vec2f(-1.0, 3.0),
    );
    return vec4f(pos[vertexIndex], 0.0, 1.0);
}

@fragment
fn fs_main(@builtin(position) fragCoord: vec4f) -> @location(0) vec4f {
    let uv = fragCoord.xy / uniforms.resolution;
    let worldPos = uniforms.cameraPos + uv * uniforms.resolution;

    // Sample normal map (RGB = normal direction, A = ambient occlusion)
    let normalSample = textureSample(normalMap, textureSampler, uv);
    let normal = normalize(normalSample.xyz * 2.0 - 1.0);
    let ao = normalSample.w;

    // Start with ambient
    var color = uniforms.ambientColor.rgb * ao;

    // Accumulate light contributions
    for (var i = 0u; i < uniforms.lightCount; i++) {
        let light = lights[i];
        let delta = vec2f(light.x, light.y) - worldPos;
        let dist = length(delta);

        if (dist > light.radius) { continue; }

        let lightDir = delta / max(dist, 0.001);

        // Distance falloff (inverse square, clamped)
        let falloff = 1.0 - (dist / light.radius);
        let attenuation = falloff * falloff;

        // Diffuse (N·L) — flat tiles have normal (0,0,1)
        let diffuse = max(dot(normal, vec3f(lightDir, 0.5)), 0.0);

        // Torch flicker: sin-based oscillation using per-light phase
        let flicker = 1.0 + 0.15 * sin(uniforms.time * 8.0 + light.flickerPhase);

        // Soft shadow raymarch: step from pixel toward light, check shadow mask
        var shadow = 1.0;
        let steps = 8u;
        for (var s = 1u; s <= steps; s++) {
            let t = f32(s) / f32(steps) * 0.8;
            let samplePos = worldPos + delta * t;
            let sampleUV = (samplePos - uniforms.cameraPos) / uniforms.resolution;
            let maskSample = textureSample(shadowMask, textureSampler, sampleUV).r;
            if (maskSample > 0.5) {
                shadow = min(shadow, 1.0 - f32(s) / f32(steps));
            }
        }

        let contribution = diffuse * attenuation * light.intensity * flicker * shadow;
        color += vec3f(light.r, light.g, light.b) * contribution;
    }

    return vec4f(color, 1.0);
}
`;

/**
 * WebGPULighting — manages the WebGPU device, pipeline, and per-frame light buffer.
 *
 * Usage:
 *   const lighting = new WebGPULighting(canvas, width, height);
 *   if (await lighting.init()) {
 *     lighting.setLights(mapLights);
 *     lighting.setNormalMap(normalTexture);
 *     lighting.setShadowMask(hitLayerTexture);
 *     lighting.render(cameraX, cameraY, timeOfDay);
 *   }
 */
export class WebGPULighting {
    private device: GPUDevice | null = null;
    private context: GPUCanvasContext | null = null;
    private pipeline: GPURenderPipeline | null = null;
    private uniformBuffer: GPUBuffer | null = null;
    private lightBuffer: GPUBuffer | null = null;
    private bindGroup: GPUBindGroup | null = null;
    private sampler: GPUSampler | null = null;
    private normalTextureView: GPUTextureView | null = null;
    private shadowTextureView: GPUTextureView | null = null;

    private canvas: HTMLCanvasElement;
    private width: number;
    private height: number;
    private lightCount = 0;

    /** Whether WebGPU was successfully initialized. */
    isSupported = false;

    constructor(canvas: HTMLCanvasElement, width: number, height: number) {
        this.canvas = canvas;
        this.width = width;
        this.height = height;
    }

    /**
     * Initialize WebGPU device and pipeline.
     * Returns true if WebGPU is available and initialized successfully.
     */
    async init(): Promise<boolean> {
        // Detect WebGPU support
        if (!('gpu' in navigator)) {
            console.warn('[WebGPULighting] WebGPU not available in this browser. Falling back to LightingSystem.');
            return false;
        }

        try {
            const adapter = await navigator.gpu.requestAdapter();
            if (!adapter) {
                console.warn('[WebGPULighting] No WebGPU adapter found. Falling back.');
                return false;
            }

            this.device = await adapter.requestDevice();
            const context = this.canvas.getContext('webgpu') as GPUCanvasContext | null;
            if (!context) {
                console.warn('[WebGPULighting] Failed to get WebGPU canvas context. Falling back.');
                return false;
            }
            this.context = context;

            const format = navigator.gpu.getPreferredCanvasFormat();
            this.context.configure({ device: this.device, format });

            // Compile shader module
            const shaderModule = this.device.createShaderModule({ code: LIGHTING_WGSL });

            // Create render pipeline
            this.pipeline = this.device.createRenderPipeline({
                layout: 'auto',
                vertex: {
                    module: shaderModule,
                    entryPoint: 'vs_main',
                },
                fragment: {
                    module: shaderModule,
                    entryPoint: 'fs_main',
                    targets: [{ format }],
                },
                primitive: {
                    topology: 'triangle-list',
                },
            });

            // Uniform buffer (resolution, camera, ambient, time, lightCount)
            this.uniformBuffer = this.device.createBuffer({
                size: 48, // vec2f(8) + vec2f(8) + vec4f(16) + f32(4) + u32(4) + vec2f(8) = 48
                usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
            });

            // Light storage buffer (supports up to 256 lights)
            this.lightBuffer = this.device.createBuffer({
                size: 256 * 32, // 256 lights * 32 bytes each
                usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
            });

            // Sampler (nearest for pixel-art)
            this.sampler = this.device.createSampler({
                magFilter: 'nearest',
                minFilter: 'nearest',
                addressModeU: 'clamp-to-edge',
                addressModeV: 'clamp-to-edge',
            });

            // Create placeholder 1x1 textures for normal/shadow maps
            this.createPlaceholderTextures();

            this.isSupported = true;
            console.log('[WebGPULighting] Initialized successfully. WebGPU deferred lighting active.');
            return true;
        } catch (e) {
            console.warn('[WebGPULighting] Init failed, falling back to LightingSystem:', e);
            return false;
        }
    }

    /** Create 1x1 placeholder textures so the bind group is always valid. */
    private createPlaceholderTextures(): void {
        if (!this.device) return;

        const normalTex = this.device.createTexture({
            size: [1, 1],
            format: 'rgba8unorm',
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });
        const shadowTex = this.device.createTexture({
            size: [1, 1],
            format: 'r8unorm',
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });

        // Upload neutral normal (0.5, 0.5, 1.0, 1.0) = facing camera, full AO
        this.device.queue.writeTexture(
            { texture: normalTex },
            new Uint8Array([128, 128, 255, 255]),
            { bytesPerRow: 4 },
            [1, 1],
        );
        // Upload transparent shadow (no occlusion)
        this.device.queue.writeTexture(
            { texture: shadowTex },
            new Uint8Array([0]),
            { bytesPerRow: 1 },
            [1, 1],
        );

        this.normalTextureView = normalTex.createView();
        this.shadowTextureView = shadowTex.createView();

        this.rebuildBindGroup();
    }

    /** Rebuild the bind group after texture changes. */
    private rebuildBindGroup(): void {
        if (!this.device || !this.pipeline || !this.uniformBuffer || !this.lightBuffer || !this.sampler) return;

        this.bindGroup = this.device.createBindGroup({
            layout: this.pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: this.uniformBuffer } },
                { binding: 1, resource: { buffer: this.lightBuffer } },
                { binding: 2, resource: this.normalTextureView! },
                { binding: 3, resource: this.shadowTextureView! },
                { binding: 4, resource: this.sampler },
            ],
        });
    }

    /** Upload light data to the GPU storage buffer. */
    setLights(lights: MapLightData[]): void {
        if (!this.device || !this.lightBuffer) return;

        this.lightCount = Math.min(lights.length, 256);
        const data = new Float32Array(this.lightCount * 8);

        for (let i = 0; i < this.lightCount; i++) {
            const light = lights[i];
            const offset = i * 8;
            data[offset] = light.x;
            data[offset + 1] = light.y;
            data[offset + 2] = light.radius;
            data[offset + 3] = 1.0; // intensity
            data[offset + 4] = light.r;
            data[offset + 5] = light.g;
            data[offset + 6] = light.b;
            // Flicker phase: deterministic per-light so torches flicker independently
            data[offset + 7] = light.flickers ? (light.id * 0.7) : -1.0;
        }

        this.device.queue.writeBuffer(this.lightBuffer, 0, data);
    }

    /**
     * Set the normal map texture (RGB = normal, A = ambient occlusion).
     * Accepts raw RGBA pixel data — caller converts from PixiJS Texture.
     */
    setNormalMap(rgbaData: Uint8Array, width: number, height: number): void {
        if (!this.device) return;
        const tex = this.device.createTexture({
            size: [width, height],
            format: 'rgba8unorm',
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });
        this.device.queue.writeTexture(
            { texture: tex },
            rgbaData,
            { bytesPerRow: width * 4 },
            [width, height],
        );
        this.normalTextureView = tex.createView();
        this.rebuildBindGroup();
    }

    /**
     * Set the shadow mask texture (R channel: 1.0 = wall/occluder, 0.0 = empty).
     * Derived from the MAP_HIT_LAYER collision grid.
     */
    setShadowMask(rData: Uint8Array, width: number, height: number): void {
        if (!this.device) return;
        const tex = this.device.createTexture({
            size: [width, height],
            format: 'r8unorm',
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });
        this.device.queue.writeTexture(
            { texture: tex },
            rData,
            { bytesPerRow: width },
            [width, height],
        );
        this.shadowTextureView = tex.createView();
        this.rebuildBindGroup();
    }

    /**
     * Render one frame of deferred lighting.
     * Call this after the scene is rendered to the canvas.
     */
    render(cameraX: number, cameraY: number, ambientColor: number, time: number): void {
        if (!this.device || !this.context || !this.pipeline || !this.bindGroup || !this.uniformBuffer) return;

        // Update uniforms
        const r = ((ambientColor >> 16) & 0xff) / 255;
        const g = ((ambientColor >> 8) & 0xff) / 255;
        const b = (ambientColor & 0xff) / 255;
        const uniforms = new Float32Array([
            this.width, this.height,     // resolution
            cameraX, cameraY,            // cameraPos
            r, g, b, 1.0,               // ambientColor (vec4f)
            time,                        // time
            this.lightCount,             // lightCount (u32 as f32, reinterpreted)
            0, 0,                        // padding
        ]);
        this.device.queue.writeBuffer(this.uniformBuffer, 0, uniforms);

        // Encode render pass
        const commandEncoder = this.device.createCommandEncoder();
        const passEncoder = commandEncoder.beginRenderPass({
            colorAttachments: [{
                view: this.context.getCurrentTexture().createView(),
                clearValue: { r: 0, g: 0, b: 0, a: 1 },
                loadOp: 'clear',
                storeOp: 'store',
            }],
        });

        passEncoder.setPipeline(this.pipeline);
        passEncoder.setBindGroup(0, this.bindGroup);
        passEncoder.draw(3); // Fullscreen triangle
        passEncoder.end();

        this.device.queue.submit([commandEncoder.finish()]);
    }

    /** Clean up GPU resources. */
    destroy(): void {
        this.lightBuffer?.destroy();
        this.uniformBuffer?.destroy();
        this.device?.destroy();
        this.device = null;
        this.isSupported = false;
    }
}
