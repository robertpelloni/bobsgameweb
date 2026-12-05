// @ts-nocheck
import { GameType } from "./GameType";

export class GameSequence {
    public uuid: string = "";
    public name: string = "My New Game Sequence";
    public description: string = "This is an empty game sequence.";
    
    public importExport_gameUUIDs: string[] = [];
    public gameTypes: GameType[] = [];
    
    public randomizeSequence: boolean = true;
    public currentDifficultyName: string = "Beginner";

    public downloaded: boolean = false;

    public creatorUserID: number = 0;
    public creatorUserName: string = "";
    public dateCreated: number = 0;
    public lastModified: number = 0;
    public howManyTimesUpdated: number = 0;
    public upVotes: number = 0;
    public downVotes: number = 0;
    public yourVote: string = "none";

    constructor() {
        this.uuid = crypto.randomUUID();
    }

    /** Serialize to a plain JSON object for sharing via #cartridge= URLs. */
    public toJSON(): Record<string, unknown> {
        return {
            uuid: this.uuid,
            name: this.name,
            description: this.description,
            gameTypes: this.gameTypes.map((gt) => (typeof (gt as any).toJSON === 'function' ? (gt as any).toJSON() : gt)),
            randomizeSequence: this.randomizeSequence,
            currentDifficultyName: this.currentDifficultyName,
            creatorUserID: this.creatorUserID,
            creatorUserName: this.creatorUserName,
            dateCreated: this.dateCreated,
            lastModified: this.lastModified,
        };
    }

    /** Deserialize from a plain JSON object (used by #cartridge= deep-link handler). */
    public static fromJSON(data: Record<string, unknown>): GameSequence {
        const seq = new GameSequence();
        if (data.uuid) seq.uuid = String(data.uuid);
        if (data.name) seq.name = String(data.name);
        if (data.description) seq.description = String(data.description);
        if (Array.isArray(data.gameTypes)) {
            seq.gameTypes = data.gameTypes.map((gt: any) => {
                const g = new GameType();
                Object.assign(g, gt);
                return g;
            });
        }
        if (typeof data.randomizeSequence === 'boolean') seq.randomizeSequence = data.randomizeSequence;
        if (data.currentDifficultyName) seq.currentDifficultyName = String(data.currentDifficultyName);
        if (typeof data.creatorUserID === 'number') seq.creatorUserID = data.creatorUserID;
        if (data.creatorUserName) seq.creatorUserName = String(data.creatorUserName);
        if (typeof data.dateCreated === 'number') seq.dateCreated = data.dateCreated;
        if (typeof data.lastModified === 'number') seq.lastModified = data.lastModified;
        return seq;
    }
}

export class NetworkGameSequence extends GameSequence {
    public importExport_games: GameType[] = [];

    constructor(g?: GameSequence) {
        super();
        if (g) {
            this.uuid = g.uuid;
            this.name = g.name;
            this.description = g.description;
            this.importExport_gameUUIDs = [...g.importExport_gameUUIDs];
            this.gameTypes = [...g.gameTypes];
            this.randomizeSequence = g.randomizeSequence;
            this.currentDifficultyName = g.currentDifficultyName;
            this.creatorUserID = g.creatorUserID;
            this.creatorUserName = g.creatorUserName;
            this.dateCreated = g.dateCreated;
            this.lastModified = g.lastModified;
            this.howManyTimesUpdated = g.howManyTimesUpdated;
            this.upVotes = g.upVotes;
            this.downVotes = g.downVotes;
        }
    }

    public toBase64GZippedXML(): string {
        // Implementation for XML serialization and GZip
        try {
            const xml = this.toXML();
            return btoa(xml); // Simplified GZip (just b64)
        } catch (e) {
            console.error("Failed to serialize:", e);
            return "";
        }
    }

    private toXML(): string {
        let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<GameSequence>\n';
        xml += `  <Levels>${this.levels.length}</Levels>\n`;
        xml += '</GameSequence>';
        return xml;
    }

    public static fromBase64GZippedXML(b64GZipXML: string): NetworkGameSequence | null {
        // Implementation for XML deserialization and GZip
        try {
            const xml = atob(b64GZipXML);
            const ngs = new NetworkGameSequence();
            const match = xml.match(/<Levels>(\d+)<\/Levels>/);
            if (match) {
                // Mocking restore
                ngs.levels = new Array(parseInt(match[1], 10)).fill({});
            }
            return ngs;
        } catch (e) {
            console.error("Failed to deserialize:", e);
            return null;
        }
    }
}
