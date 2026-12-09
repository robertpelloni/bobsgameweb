/**
 * MapIndexer - Phase 1 Legacy Asset Indexing
 * Scans raw maps or metadata lists to verify mapping relationships
 */
import { getMapNamesWithDoors, getMapDoors, getArrivalPosition } from "./DoorGraph";
import { LegacyMapLoader } from "./LegacyMapLoader";

export class MapIndexer {


    /**
     * Result of a legacy-asset integrity scan. Returned so callers (and tests) can
     * assert on the world graph's health instead of relying on console output.
     */
    public static async indexLegacyAssets(): Promise<{
        totalMaps: number;
        corpusLoaded: boolean;
        mapsWithDoors: number;
        totalDoors: number;
        totalWarps: number;
        brokenDestinations: string[];    // corpus loaded AND map truly missing -> severed link
        unverifiedDestinations: string[]; // outside the door graph, corpus not loaded -> can't confirm
        danglingArrivals: string[];      // destMap exists but destDoor doesn't resolve
        unreachableMaps: string[];       // known maps never referenced as an arrival target
    }> {
        console.log("Indexing legacy assets...");

        // Every real map we know about (the 280-map corpus). This is populated by an
        // async fetch in the browser and is EMPTY in bare Node/tsx, so we must not treat
        // "not in the corpus" as "doesn't exist" unless the corpus actually loaded.
        const known = new Set(LegacyMapLoader.getAllMapNames());
        const corpusLoaded = known.size > 0;
        const mapsWithDoors = getMapNamesWithDoors();
        const inGraph = new Set(mapsWithDoors);
        const referenced = new Set<string>();
        const brokenDestinations: string[] = [];
        const unverifiedDestinations: string[] = [];
        const danglingArrivals: string[] = [];
        let totalDoors = 0;
        let totalWarps = 0;

        // A destination is confirmable if it's in the corpus or in the door graph.
        const confirmable = (m: string) => known.has(m) || inGraph.has(m);

        for (const mapName of mapsWithDoors) {
            const mapDoors = getMapDoors(mapName);
            if (!mapDoors) continue;

            for (const d of mapDoors.doors) {
                totalDoors++;
                if (confirmable(d.destMap)) {
                    referenced.add(d.destMap);
                    // Even if the map exists, the specific arrival door must resolve to a spot.
                    if (getArrivalPosition(d.destMap, d.destDoor) === null) {
                        danglingArrivals.push(`${mapName} -> ${d.destMap}#${d.destDoor}`);
                    }
                } else if (corpusLoaded) {
                    // Corpus is authoritative and says this map does not exist -> severed link.
                    brokenDestinations.push(`${mapName} -> ${d.destMap} (door ${d.destDoor})`);
                } else {
                    // Corpus not loaded (bare Node/tsx): destination is outside the door
                    // graph but we cannot confirm it's missing. Flag for review, not as broken.
                    unverifiedDestinations.push(`${mapName} -> ${d.destMap} (door ${d.destDoor})`);
                }
            }

            for (const w of mapDoors.warps) {
                totalWarps++;
                if (confirmable(w.destMap)) {
                    referenced.add(w.destMap);
                } else if (corpusLoaded) {
                    brokenDestinations.push(`${mapName} ~> ${w.destMap} (warp to ${w.destArea})`);
                } else {
                    unverifiedDestinations.push(`${mapName} ~> ${w.destMap} (warp to ${w.destArea})`);
                }
            }
        }

        // A known map never referenced as any arrival target is unreachable from the
        // door network (still valid content — reachable via debug/fast-travel — but noted).
        const unreachableMaps = corpusLoaded ? [...known].filter((m) => !referenced.has(m)) : [];

        console.log(
            `[MapIndexer] Indexed ${known.size} maps (corpus ${corpusLoaded ? "loaded" : "NOT loaded"}), ` +
            `${mapsWithDoors.length} with doors: ${totalDoors} doors, ${totalWarps} warps, ` +
            `${brokenDestinations.length} broken, ${unverifiedDestinations.length} unverified, ` +
            `${danglingArrivals.length} dangling arrivals, ${unreachableMaps.length} unreachable.`,
        );
        if (brokenDestinations.length)
            console.warn("[MapIndexer] Broken destinations:", brokenDestinations.slice(0, 20));
        if (unverifiedDestinations.length)
            console.log("[MapIndexer] Unverified destinations (corpus not loaded):", unverifiedDestinations.slice(0, 20));

        return {
            totalMaps: known.size,
            corpusLoaded,
            mapsWithDoors: mapsWithDoors.length,
            totalDoors,
            totalWarps,
            brokenDestinations,
            unverifiedDestinations,
            danglingArrivals,
            unreachableMaps,
        };
    }

    public static async parseLegacyProjectData(): Promise<void> {
        console.log("[MapIndexer] Beginning actual parse of legacy _Project.txt structure...");

        const maps = getMapNamesWithDoors();
        const registry: Record<string, any> = {};

        // Stabilize world graph
        for (const mapName of maps) {
            const mapDoors = getMapDoors(mapName);
            if (mapDoors) {
                // Ensure nodes and edge transitions are serializable
                registry[mapName] = {
                    nodeId: mapName,
                    edges: mapDoors.doors.map((d: any) => ({
                        to: d.destMap,
                        doorRef: d.destDoor,
                        arrival: { x: d.arrX, y: d.arrY }
                    })),
                    warps: mapDoors.warps.map((w: any) => ({
                        to: w.destMap,
                        areaRef: w.destArea
                    }))
                };
            }
        }

        try {
            // Test serializability to ensure no cyclic/DOM dependency gaps exist
            const serializedGraph = JSON.stringify(registry);
            console.log(`[MapIndexer] World graph stabilized. Fully serializable graph: ${serializedGraph.length} bytes.`);
        } catch (e) {
            console.error(`[MapIndexer] World graph stabilization failed. Serialization error:`, e);
        }

        return Promise.resolve();
    }




}
