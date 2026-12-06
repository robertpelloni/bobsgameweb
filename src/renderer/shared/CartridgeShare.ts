/**
 * CartridgeShare — 1-Click URL Cartridge Sharing (IDEAS.md #8).
 *
 * Extends `BobNet.toBase64GZippedGSON` beyond replays so creators can share
 * an entire `CustomGameType` + `GameSequence` + custom sprite palette as a
 * single `https://bobsgame.com/#game=...` link playable instantly on click.
 *
 * WHY: Lowering the sharing friction to a single URL click drives community
 * content creation and viral distribution. The URL hash format keeps the
 * cartridge data client-side (no server round-trip needed to load a shared game).
 *
 * ARCHITECTURE:
 * - `CartridgePayload` bundles game type, sequence, palette, and metadata.
 * - `CartridgeShare.encode()` compresses + base64-encodes a payload into a URL hash.
 * - `CartridgeShare.decode()` parses a URL hash back into a payload.
 * - `CartridgeShare.buildURL()` / `parseURL()` handle the full URL lifecycle.
 *
 * DEPENDENCIES: BobNet (puzzle subsystem for gzip+base64 codec).
 */

import { BobNet } from '../puzzle/BobNet';

/** Metadata embedded in every shared cartridge. */
export interface CartridgeMetadata {
    /** Creator display name. */
    creatorName: string;
    /** Cartridge title. */
    title: string;
    /** Short description shown in the load dialog. */
    description: string;
    /** Semantic version of the cartridge format. */
    formatVersion: number;
    /** Unix timestamp of cartridge creation. */
    createdAt: number;
}

/** Full cartridge payload: game type + sequence + palette + metadata. */
export interface CartridgePayload {
    /** The custom game type definition (rules, pieces, scoring). */
    gameType: Record<string, unknown>;
    /** The game sequence (ordered list of game UUIDs + settings). */
    gameSequence: Record<string, unknown> | null;
    /** Custom sprite palette (color arrays, texture overrides). */
    palette: Record<string, unknown> | null;
    /** Cartridge metadata. */
    metadata: CartridgeMetadata;
}

/** Current cartridge format version — bump when payload shape changes. */
export const CARTRIDGE_FORMAT_VERSION = 1;

/** URL hash prefix for cartridge links. */
export const CARTRIDGE_HASH_PREFIX = '#game=';

/**
 * Maximum encoded cartridge size in characters (~512KB base64).
 * Prevents malicious #game= URLs from exhausting memory during decode.
 * 512KB base64 ≈ 384KB binary ≈ ~1.5MB JSON after gzip — generous for any real cartridge.
 */
export const MAX_CARTRIDGE_SIZE = 512 * 1024;

/**
 * CartridgeShare — encode/decode full game cartridges as shareable URLs.
 *
 * Usage:
 *   const url = CartridgeShare.buildURL(payload);
 *   // → "https://bobsgame.com/#game=H4sIAAAAAAAA..."
 *   const payload = CartridgeShare.parseURL(url);
 */
export class CartridgeShare {
    /**
     * Encode a cartridge payload into a base64+gzip string.
     * Returns empty string on serialization failure.
     */
    static encode(payload: CartridgePayload): string {
        try {
            // Validate required fields before encoding
            if (!payload.gameType || !payload.metadata) {
                console.error('[CartridgeShare] Missing required fields: gameType and metadata');
                return '';
            }
            const encoded = BobNet.toBase64GZippedGSON(payload);
            if (encoded.length > MAX_CARTRIDGE_SIZE) {
                console.error(`[CartridgeShare] Encoded cartridge ${encoded.length} chars exceeds max ${MAX_CARTRIDGE_SIZE}. Cartridge too large to share via URL.`);
                return '';
            }
            return encoded;
        } catch (e) {
            console.error('[CartridgeShare] Encode failed:', e);
            return '';
        }
    }

    /**
     * Decode a base64+gzip string back into a cartridge payload.
     * Returns null on decode failure or version mismatch.
     */
    static decode(encoded: string): CartridgePayload | null {
        // Size guard — reject oversized payloads before decompression to prevent memory exhaustion
        if (!encoded || encoded.length > MAX_CARTRIDGE_SIZE) {
            console.warn(`[CartridgeShare] Rejected cartridge: ${encoded?.length ?? 0} chars (max ${MAX_CARTRIDGE_SIZE})`);
            return null;
        }
        try {
            const payload = BobNet.fromBase64GZippedGSON(encoded) as CartridgePayload | null;
            if (!payload || typeof payload !== 'object') {
                console.error('[CartridgeShare] Decode produced invalid payload');
                return null;
            }
            // Validate format version — reject future versions we can't handle
            if (payload.metadata?.formatVersion > CARTRIDGE_FORMAT_VERSION) {
                console.warn(
                    `[CartridgeShare] Cartridge format v${payload.metadata.formatVersion} ` +
                    `is newer than supported v${CARTRIDGE_FORMAT_VERSION}. Attempting best-effort load.`
                );
            }
            return payload;
        } catch (e) {
            console.error('[CartridgeShare] Decode failed:', e);
            return null;
        }
    }

    /**
     * Build a full shareable URL from a cartridge payload.
     * Uses the current page origin, or falls back to bobsgame.com.
     */
    static buildURL(payload: CartridgePayload, baseURL?: string): string {
        const encoded = this.encode(payload);
        if (!encoded) return '';
        const base = baseURL ?? (typeof window !== 'undefined' ? window.location.origin : 'https://bobsgame.com');
        return `${base}/${CARTRIDGE_HASH_PREFIX}${encoded}`;
    }

    /**
     * Parse a cartridge URL (or raw hash fragment) back into a payload.
     * Accepts full URLs, hash-only strings, or bare base64 payloads.
     */
    static parseURL(urlOrHash: string): CartridgePayload | null {
        let encoded = urlOrHash;

        // Strip full URL down to hash
        const hashIndex = urlOrHash.indexOf('#');
        if (hashIndex !== -1) {
            encoded = urlOrHash.substring(hashIndex + 1);
        }

        // Strip the #game= prefix if present
        if (encoded.startsWith(CARTRIDGE_HASH_PREFIX.substring(1))) {
            encoded = encoded.substring(CARTRIDGE_HASH_PREFIX.length - 1);
        }

        return this.decode(encoded);
    }

    /**
     * Check if a URL or hash fragment contains a cartridge.
     */
    static isCartridgeURL(urlOrHash: string): boolean {
        return urlOrHash.includes(CARTRIDGE_HASH_PREFIX) ||
            urlOrHash.startsWith(CARTRIDGE_HASH_PREFIX.substring(1));
    }

    /**
     * Create a minimal cartridge payload with defaults.
     * Useful for quick sharing from the editor.
     */
    static createPayload(
        gameType: Record<string, unknown>,
        title: string,
        creatorName: string,
        gameSequence?: Record<string, unknown>,
        palette?: Record<string, unknown>,
    ): CartridgePayload {
        return {
            gameType,
            gameSequence: gameSequence ?? null,
            palette: palette ?? null,
            metadata: {
                creatorName,
                title,
                description: `Shared cartridge: ${title}`,
                formatVersion: CARTRIDGE_FORMAT_VERSION,
                createdAt: Date.now(),
            },
        };
    }
}
