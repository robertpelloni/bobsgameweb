import { Entity, EntityId } from './Entity';
import { Component } from './Component';
import { System } from './System';

export interface WorldState {
    tick: number;
    entities: string; // JSON serialized
}

export class World {
    private entities: Map<EntityId, Map<string, Component>> = new Map();
    private systems: System[] = [];
    
    private currentTick: number = 0;
    private history: WorldState[] = [];
    private readonly MAX_HISTORY = 60;

    public createEntity(): EntityId {
        const entity = new Entity();
        this.entities.set(entity.id, new Map());
        return entity.id;
    }

    public addComponent(entityId: EntityId, component: Component): void {
        const entityComponents = this.entities.get(entityId);
        if (entityComponents) {
            component.entityId = entityId;
            entityComponents.set(component.typeName, component);
        }
    }

    public getComponent<T extends Component>(entityId: EntityId, typeName: string): T | undefined {
        return this.entities.get(entityId)?.get(typeName) as T;
    }

    public addSystem(system: System): void {
        this.systems.push(system);
    }

    
 public removeEntity(entityId: EntityId): void {
 this.entities.delete(entityId);
 }

 public saveState(): WorldState {
        // Safe serializer that skips PixiJS objects and circular refs
        const safeStringify = (obj: any, seen = new WeakSet()): any => {
            if (obj === null || typeof obj !== 'object') return obj;
            if (seen.has(obj)) return '[Circular]';
            seen.add(obj);
            if (obj.constructor?.name && [
                'Container','Graphics','Sprite','Text','Texture','Renderer',
                'Application','Ticker','EventEmitter','DisplayObject','Canvas',
                'WebGLRenderer','Shader','Filter','Geometry','Mesh','Particle'
            ].includes(obj.constructor.name)) return '[' + obj.constructor.name + ']';
            if (Array.isArray(obj)) return obj.map((v: any) => safeStringify(v, seen));
            const result: any = {};
            for (const key of Object.keys(obj)) {
                try { result[key] = safeStringify(obj[key], seen); }
                catch { result[key] = '[Error]'; }
            }
            return result;
        };
        const entitiesObj: any = {};
        for (const [id, comps] of this.entities) {
            entitiesObj[id] = {};
            for (const [type, comp] of comps) {
                try { entitiesObj[id][type] = safeStringify(comp); }
                catch { entitiesObj[id][type] = { typeName: (comp as any).typeName || 'unknown' }; }
            }
        }
        return {
            tick: this.currentTick,
            entities: JSON.stringify(entitiesObj)
        };
    }

    /**
     * Restore a snapshot produced by `saveState()`.
     *
     * WHY this is a data-merge (not a full re-instantiation): `saveState()` serializes
     * each component with `safeStringify`, which degrades non-serializable PixiJS refs
     * (Container/Sprite/Texture/...) to `"[ClassName]"` placeholder strings and circular
     * refs to `"[Circular]"`. Those cannot round-trip through JSON, so a faithful rollback
     * must NOT blindly `Object.assign` the parsed data back (that would overwrite live
     * PixiJS refs with junk strings). Instead we merge only the genuinely-serializable
     * scalar/array fields back onto the EXISTING component instances, preserving class
     * identity + renderer refs, which is exactly what deterministic logic rollback needs.
     *
     * Limitation (honest): entities/components that exist in the snapshot but not in the
     * live world are not re-created here (that needs a component registry/factory to map a
     * `typeName` back to a class + its PixiJS wiring). They are counted and logged rather
     * than silently dropped. Re-enabling per-frame rollback history is still gated on the
     * serialization cost noted in `update()`, independent of this now-working restore.
     */
    public loadState(state: WorldState): void {
        this.currentTick = state.tick;
        let entitiesObj: Record<string, Record<string, unknown>>;
        try {
            entitiesObj = JSON.parse(state.entities);
        } catch (e) {
            console.error('[World] loadState: snapshot is not valid JSON, aborting restore:', e);
            return;
        }

        // `safeStringify` emits these markers for values we must NOT copy back over live refs.
        const isPlaceholder = (v: unknown): boolean =>
            typeof v === 'string' && v.startsWith('[') && v.endsWith(']');

        let restoredFields = 0;
        let skippedRefs = 0;
        let missingEntities = 0;
        let missingComponents = 0;

        for (const [idStr, compsObj] of Object.entries(entitiesObj)) {
            // JSON object keys are strings; the live entity Map keys may be numbers, so
            // match on the stringified key rather than assuming a key type.
            let live: Map<string, unknown> | undefined;
            for (const [eid, comps] of this.entities) {
                if (String(eid) === idStr) { live = comps as Map<string, unknown>; break; }
            }
            if (!live) { missingEntities++; continue; }

            for (const [type, data] of Object.entries(compsObj)) {
                const comp = live.get(type) as Record<string, unknown> | undefined;
                if (!comp || data === null || typeof data !== 'object') { missingComponents++; continue; }
                // Merge serializable fields back; leave placeholder refs (PixiJS/circular) intact.
                for (const [field, value] of Object.entries(data as Record<string, unknown>)) {
                    if (isPlaceholder(value)) { skippedRefs++; continue; }
                    (comp as Record<string, unknown>)[field] = value;
                    restoredFields++;
                }
            }
        }

        console.log(
            `[World] Rolled back to tick ${state.tick}: restored ${restoredFields} fields, ` +
            `preserved ${skippedRefs} non-serializable refs, ` +
            `${missingEntities} unknown entities / ${missingComponents} unknown components skipped.`,
        );
    }

    public update(dt: number): void {
        // Deterministic fixed-timestep logic would go here
        this.currentTick++;
        
        for (const system of this.systems) {
            system.update(dt, this.entities);
        }

        // Store history for rollback (disabled - loadState is stub, serialization too expensive per-frame)
        // this.history.push(this.saveState());
        // if (this.history.length > this.MAX_HISTORY) {
        //     this.history.shift();
        // }
    }

    public get tick(): number {
        return this.currentTick;
    }
}

