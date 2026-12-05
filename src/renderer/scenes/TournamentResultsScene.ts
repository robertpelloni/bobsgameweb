import { SafeHTML } from "../ui/SafeHTML";
import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { Scene, SceneConfig } from '../state/Scene';

export interface TournamentResultData {
    winnerName: string;
    finalBracket: any[];
    /** Match history for bracket visualization: each entry has round, player1, player2, winner. */
    matches?: Array<{ round?: number; player1?: string; player2?: string; winner?: string }>;
    stats: {
        totalGames: number;
        topCombo: number;
        topChain: number;
    };
}

export class TournamentResultsScene extends Scene<SceneConfig> {
    private data: TournamentResultData;
    private uiElements: HTMLElement[] = [];

    constructor(config: SceneConfig & { data: TournamentResultData }) {
        super(config);
        this.data = (config as any).data;
    }

    public async create(): Promise<void> {
        const style = new TextStyle({
            fill: '#ffcc00',
            fontSize: 48,
            fontWeight: 'bold',
            dropShadow: {
                alpha: 0.5,
                angle: Math.PI / 6,
                blur: 4,
                color: '#000000',
                distance: 6,
            }
        });

        const title = new Text({ text: 'TOURNAMENT COMPLETE', style });
        title.anchor.set(0.5, 0);
        title.position.set(this.app.screen.width / 2, 50);
        this.container.addChild(title);

        const winnerStyle = new TextStyle({
            fill: '#ffffff',
            fontSize: 36,
            fontWeight: 'bold'
        });

        const winnerText = new Text({ text: `WINNER: ${this.data.winnerName}`, style: winnerStyle });
        winnerText.anchor.set(0.5, 0);
        winnerText.position.set(this.app.screen.width / 2, 130);
        this.container.addChild(winnerText);

        this.createStatsUI();
        this.createBracketPreview();
        this.createButtons();
    }

    private createStatsUI(): void {
        const statsDiv = document.createElement('div');
        statsDiv.style.position = 'absolute';
        statsDiv.style.left = '50%';
        statsDiv.style.top = '200px';
        statsDiv.style.transform = 'translateX(-50%)';
        statsDiv.style.width = '400px';
        statsDiv.style.background = 'rgba(0,0,0,0.7)';
        statsDiv.style.color = 'white';
        statsDiv.style.padding = '20px';
        statsDiv.style.borderRadius = '8px';
        statsDiv.style.border = '1px solid #ffcc00';
        statsDiv.style.fontFamily = 'monospace';

        SafeHTML.set(statsDiv, `
            <h3 style="margin-top:0; color:#ffcc00; text-align:center;">TOURNAMENT STATS</h3>
            <div style="display:flex; justify-content:space-between; margin: 10px 0;">
                <span>Total Matches:</span>
                <span>${this.data.stats.totalGames}</span>
            </div>
            <div style="display:flex; justify-content:space-between; margin: 10px 0;">
                <span>Highest Combo:</span>
                <span>${this.data.stats.topCombo}</span>
            </div>
            <div style="display:flex; justify-content:space-between; margin: 10px 0;">
                <span>Highest Chain:</span>
                <span>${this.data.stats.topChain}</span>
            </div>
        `);

        document.body.appendChild(statsDiv);
        this.uiElements.push(statsDiv);
    }

    private createBracketPreview(): void {
        const bracketDiv = document.createElement('div');
        bracketDiv.style.position = 'absolute';
        bracketDiv.style.left = '50%';
        bracketDiv.style.top = '380px';
        bracketDiv.style.transform = 'translateX(-50%)';
        bracketDiv.style.width = '600px';
        bracketDiv.style.height = '200px';
        bracketDiv.style.background = 'rgba(0,0,0,0.5)';
        bracketDiv.style.border = '1px solid #444';
        bracketDiv.style.display = 'flex';
        bracketDiv.style.alignItems = 'center';
        bracketDiv.style.justifyContent = 'center';
        bracketDiv.style.color = '#ccc';
        bracketDiv.style.overflow = 'auto';
        // Render the tournament bracket from match history data.
        // Each round is a column; winners advance to the next column.
        const matches = this.data.matches || [];
        const rounds: Array<Array<{ p1: string; p2: string; winner: string }>> = [];
        for (const m of matches) {
            const round = m.round ?? 0;
            if (!rounds[round]) rounds[round] = [];
            rounds[round].push({ p1: m.player1 ?? '?', p2: m.player2 ?? '?', winner: m.winner ?? '?' });
        }
        if (rounds.length === 0) {
            SafeHTML.set(bracketDiv, '<div style="color:#888; font-size:14px;">No bracket data available</div>');
        } else {
            const cols = rounds.map((matches, ri) => {
                const rows = matches.map((m) => {
                    const isWinner1 = m.winner === m.p1;
                    const isWinner2 = m.winner === m.p2;
                    return `<div style="margin:4px 0; font-size:11px;">
                        <div style="padding:2px 6px; background:${isWinner1 ? '#2a4a2a' : '#1a1a1a'}; border:1px solid ${isWinner1 ? '#4a8a4a' : '#333'}; border-radius:3px;">${m.p1}</div>
                        <div style="padding:2px 6px; background:${isWinner2 ? '#2a4a2a' : '#1a1a1a'}; border:1px solid ${isWinner2 ? '#4a8a4a' : '#333'}; border-radius:3px;">${m.p2}</div>
                    </div>`;
                }).join('');
                return `<div style="display:flex; flex-direction:column; justify-content:center; min-width:120px;">
                    <div style="text-align:center; font-size:10px; color:#888; margin-bottom:4px;">Round ${ri + 1}</div>
                    ${rows}
                </div>`;
            }).join('<div style="display:flex; align-items:center; color:#555; font-size:18px; padding:0 4px;">→</div>');
            SafeHTML.set(bracketDiv, `<div style="display:flex; align-items:center; justify-content:center; height:100%; gap:0;">${cols}</div>`);
        }
        
        document.body.appendChild(bracketDiv);
        this.uiElements.push(bracketDiv);
    }

    private createButtons(): void {
        const btnDiv = document.createElement('div');
        btnDiv.style.position = 'absolute';
        btnDiv.style.left = '50%';
        btnDiv.style.bottom = '50px';
        btnDiv.style.transform = 'translateX(-50%)';
        SafeHTML.set(btnDiv, `
            <button id="exitTourneyBtn" style="padding: 15px 30px; font-size: 20px; background: #ffcc00; color: black; border: none; font-weight: bold; cursor: pointer; border-radius: 4px;">RETURN TO LOBBY</button>
        `);
        document.body.appendChild(btnDiv);
        this.uiElements.push(btnDiv);

        document.getElementById('exitTourneyBtn')!.onclick = () => {
            this.manager.pop(); // pop to lobby
        };
    }

    public onUpdate(dt: number): void {
        // Nothing to update
    }

    protected async destroy(): Promise<void> {
        for (const el of this.uiElements) el.remove();
        this.uiElements = [];
    }
}
