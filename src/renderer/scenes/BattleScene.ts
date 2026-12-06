import { Container, Graphics, Text, TextStyle, Sprite, Texture } from 'pixi.js';
import { Scene, SceneConfig } from '../state/Scene';
import { StateManager } from '../state/StateManager';
import { InputManager, Key } from '../input/InputManager';
import { CombatComponent } from '../engine/ecs/components/CombatComponent';
import { AudioManager } from '../audio/AudioManager';
import { AchievementManager } from '../data/AchievementManager';
import { OverdriveBattle, OverdriveBattleConfig } from '../engine/puzzle/OverdriveBattle';

export interface BattleSceneConfig extends SceneConfig {
    player: CombatComponent;
    enemy: CombatComponent;
    /** Overdrive battle config (IDEAS.md #3) — enables puzzle-combat hybrid mode. */
    overdriveBattle?: Partial<OverdriveBattleConfig>;
}

interface DamagePopup {
    text: Text;
    life: number;
    maxLife: number;
    vy: number;
}

export class BattleScene extends Scene<BattleSceneConfig> {
    private background!: Graphics;
    private logText!: Text;
    private turn: 'player' | 'enemy' | 'animating' = 'player';
    
    private playerSprite!: Sprite;
    private enemySprite!: Sprite;
    private playerHpBar!: Graphics;
    private enemyHpBar!: Graphics;
    private playerHpText!: Text;
    private enemyHpText!: Text;
    
    private actionMenu!: Container;
    private menuOptions: string[] = [];
    private menuCursorPos = 0;
    private menuTexts: Text[] = [];
    private playerDefending = false;
    private popups: DamagePopup[] = [];
    private shakeAmount: number = 0;
    
    private pOriginalX: number = 0;
    private pOriginalY: number = 0;
    private eOriginalX: number = 0;
    private eOriginalY: number = 0;
    /** Overdrive battle bridge (IDEAS.md #3) — puzzle clears charge spell meters and stagger bosses. */
    private overdriveBattle: OverdriveBattle | null = null;

    constructor(config: BattleSceneConfig) {
        super(config);
    }

    public async create(): Promise<void> {
        this.createBackground();
        this.createSprites();
        this.createUI();
        this.updateHealthBars();
        if (this.overdriveBattle) {
            this.logMessage(`Boss HP: ${this.overdriveBattle.bossHP}/${this.overdriveBattle.config.bossMaxHP}`);
        }
        this.logMessage(`A battle begins!`);
        this.playBattleMusic();
        // Overdrive battle bridge (IDEAS.md #3) — initialize if config provided
        if (this.config.overdriveBattle) {
            this.overdriveBattle = new OverdriveBattle(this.config.overdriveBattle);
            this.logMessage(`Overdrive Battle: ${this.overdriveBattle.config.bossName} appears!`);
        }
    }

    private createBackground(): void {
        this.background = new Graphics();
        
        // Draw a stylized battle background (gradient-like or striped)
        for (let i = 0; i < this.height; i += 20) {
            this.background.rect(0, i, this.width, 20);
            this.background.fill({ color: (i % 40 === 0) ? 0x221133 : 0x1a0a2a, alpha: 1.0 });
        }
        
        // Floor ellipse
        this.background.ellipse(this.width / 2, this.height / 2 + 100, 300, 80);
        this.background.fill({ color: 0x332244, alpha: 0.8 });
        
        this.container.addChild(this.background);
    }

    private createSprites(): void {
        // Player Sprite (Left)
        const pGfx = new Graphics();
        pGfx.rect(-32, -48, 64, 96);
        pGfx.fill(0x3366ff);
        pGfx.stroke({ color: 0xffffff, width: 2 });
        this.playerSprite = new Sprite(this.app.renderer.generateTexture(pGfx));
        this.playerSprite.anchor.set(0.5, 1.0);
        this.pOriginalX = this.width / 4;
        this.pOriginalY = this.height / 2 + 100;
        this.playerSprite.position.set(this.pOriginalX, this.pOriginalY);
        
        // Enemy Sprite (Right)
        const eGfx = new Graphics();
        eGfx.rect(-40, -60, 80, 120);
        eGfx.fill(0xaa0000);
        eGfx.stroke({ color: 0xffaa00, width: 3 });
        this.enemySprite = new Sprite(this.app.renderer.generateTexture(eGfx));
        this.enemySprite.anchor.set(0.5, 1.0);
        this.eOriginalX = this.width * 3 / 4;
        this.eOriginalY = this.height / 2 + 100;
        this.enemySprite.position.set(this.eOriginalX, this.eOriginalY);

        this.container.addChild(this.playerSprite, this.enemySprite);
    }

    private createUI(): void {
        // Combat Log Box
        const logBox = new Graphics();
        logBox.rect(20, 20, this.width - 40, 80);
        logBox.fill({ color: 0x000000, alpha: 0.8 });
        logBox.stroke({ color: 0xffffff, width: 2 });
        this.container.addChild(logBox);

        const style = new TextStyle({ fill: '#ffffff', fontSize: 20, fontFamily: 'monospace' });
        this.logText = new Text({ text: '', style });
        this.logText.position.set(40, 40);
        this.container.addChild(this.logText);

        // Action Menu (4 options with cursor)
        this.actionMenu = new Container();
        const menuBg = new Graphics();
        menuBg.rect(0, 0, 240, 215);
        menuBg.fill({ color: 0x000000, alpha: 0.85 });
        menuBg.stroke({ color: 0x00ff00, width: 2 });
        this.actionMenu.addChild(menuBg);
        
        this.menuOptions = ['ATTACK', 'MAGIC', 'DEFEND', 'ITEMS', 'FLEE'];
        this.menuCursorPos = 0;
        this.menuTexts = [];
        for (let i = 0; i < this.menuOptions.length; i++) {
            const t = new Text({ text: (i === 0 ? '▶ ' : '  ') + this.menuOptions[i], style: { fill: '#00ff00', fontSize: 20, lineHeight: 36 } });
            t.position.set(20, 15 + i * 36);
            this.actionMenu.addChild(t);
            this.menuTexts.push(t);
        }
        
        this.actionMenu.position.set(40, this.height - 258);
        this.container.addChild(this.actionMenu);

        // Health Bars
        this.playerHpBar = new Graphics();
        this.playerHpText = new Text({ text: 'HP', style: { fill: '#fff', fontSize: 16 } });
        this.playerHpBar.position.set(this.pOriginalX - 60, this.pOriginalY + 20);
        this.playerHpText.position.set(this.pOriginalX - 60, this.pOriginalY + 35);

        this.enemyHpBar = new Graphics();
        this.enemyHpText = new Text({ text: 'HP', style: { fill: '#fff', fontSize: 16 } });
        this.enemyHpBar.position.set(this.eOriginalX - 60, this.eOriginalY + 20);
        this.enemyHpText.position.set(this.eOriginalX - 60, this.eOriginalY + 35);

        this.container.addChild(this.playerHpBar, this.playerHpText, this.enemyHpBar, this.enemyHpText);
    }

    private updateHealthBars(): void {
        const p1 = this.config.player;
        const e1 = this.config.enemy;

        const drawBar = (g: Graphics, hp: number, max: number) => {
            g.clear();
            g.rect(0, 0, 120, 10);
            g.fill(0x550000);
            const pct = Math.max(0, Math.min(1, hp / max));
            if (pct > 0) {
                g.rect(0, 0, 120 * pct, 10);
                g.fill(pct > 0.5 ? 0x00ff00 : pct > 0.2 ? 0xffff00 : 0xff0000);
            }
            g.stroke({ color: 0xffffff, width: 1 });
        };

        drawBar(this.playerHpBar, p1.hp, p1.maxHp);
        this.playerHpText.text = `HP: ${Math.max(0, Math.floor(p1.hp))}/${p1.maxHp}`;
        
        drawBar(this.enemyHpBar, e1.hp, e1.maxHp);
        this.enemyHpText.text = `HP: ${Math.max(0, Math.floor(e1.hp))}/${e1.maxHp}`;
    }

    private logMessage(msg: string): void {
        this.logText.text = msg;
    }

    private spawnDamageNumber(x: number, y: number, amount: number, color: number = 0xffffff): void {
        const style = new TextStyle({
            fontFamily: 'Arial Black, Arial, sans-serif',
            fontSize: 36,
            fontWeight: 'bold',
            fill: color,
            stroke: { color: 0x000000, width: 5 },
            dropShadow: { color: 0x000000, blur: 4, distance: 3 },
            align: 'center'
        });

        const text = new Text({ text: amount.toString(), style });
        text.anchor.set(0.5);
        text.position.set(x, y - 50);
        this.container.addChild(text);

        this.popups.push({ text, life: 1.0, maxLife: 1.0, vy: -100 });
    }

    private triggerShake(intensity: number): void {
        this.shakeAmount = intensity;
    }

    private playBattleMusic(): void {
        // Stop current music and play battle theme (using dummy asset logic)
        AudioManager.stopAllMusic();
        if (AudioManager.isLoaded('game_music')) {
            AudioManager.playMusic('game_music', { volume: 0.6 });
        }
    }

    protected onUpdate(dt: number): void {
        this.updatePopups(dt);
        this.updateShake(dt);

        if (this.turn === 'player') {
            this.actionMenu.alpha = 1.0;

            // Menu navigation
            if (InputManager.isUpPressed()) {
                this.menuCursorPos = (this.menuCursorPos - 1 + this.menuOptions.length) % this.menuOptions.length;
                this.updateMenuCursor();
            }
            if (InputManager.isDownPressed()) {
                this.menuCursorPos = (this.menuCursorPos + 1) % this.menuOptions.length;
                this.updateMenuCursor();
            }

            if (InputManager.isActionPressed() || InputManager.isKeyPressed(Key.Enter)) {
                this.executeMenuAction(this.menuCursorPos);
            }
            if (InputManager.isCancelPressed()) {
                this.flee();
            }
        } else if (this.turn === 'enemy') {
            this.actionMenu.alpha = 0.5;
            this.turn = 'animating';
            setTimeout(() => this.enemyAttack(), 1000);
        }
    }

    private updateMenuCursor(): void {
        for (let i = 0; i < this.menuTexts.length; i++) {
            this.menuTexts[i].text = (i === this.menuCursorPos ? '▶ ' : '  ') + this.menuOptions[i];
        }
    }

    private executeMenuAction(index: number): void {
        switch (index) {
            case 0: this.playerAttack(); break;
            case 1: this.playerMagic(); break;
            case 2: this.playerDefend(); break;
            case 3: this.playerUseItem(); break;
            case 4: this.flee(); break;
        }
    }

    private updatePopups(dt: number): void {
        for (let i = this.popups.length - 1; i >= 0; i--) {
            const p = this.popups[i];
            p.life -= dt;
            if (p.life <= 0) {
                p.text.destroy();
                this.popups.splice(i, 1);
            } else {
                p.vy += 400 * dt; // Gravity
                p.text.y += p.vy * dt;
                if (p.life < 0.3) p.text.alpha = p.life / 0.3;
            }
        }
    }

    private updateShake(dt: number): void {
        if (this.shakeAmount > 0) {
            const sx = (Math.random() - 0.5) * this.shakeAmount;
            const sy = (Math.random() - 0.5) * this.shakeAmount;
            this.container.position.set(sx, sy);
            this.shakeAmount -= 50 * dt;
            if (this.shakeAmount <= 0) {
                this.shakeAmount = 0;
                this.container.position.set(0, 0);
            }
        }
    }

    private animateLunge(sprite: Sprite, originalX: number, originalY: number, direction: number, onComplete: () => void): void {
        const lungeDist = 50 * direction;
        sprite.x = originalX + lungeDist;
        
        // Quick snap back
        const returnInterval = setInterval(() => {
            sprite.x -= lungeDist * 0.2;
            if (Math.abs(sprite.x - originalX) < 2) {
                sprite.x = originalX;
                clearInterval(returnInterval);
                onComplete();
            }
        }, 16);
    }

    private playerAttack(): void {
        this.turn = 'animating';
        this.logMessage(`You lunge forward!`);
        
        this.animateLunge(this.playerSprite, this.pOriginalX, this.pOriginalY, 1, () => {
            const dmg = Math.max(1, this.config.player.atk - this.config.enemy.def);
            const crit = Math.random() < 0.1;
            const finalDmg = crit ? dmg * 2 : dmg;
            
            this.config.enemy.hp -= finalDmg;
            
            this.triggerShake(crit ? 15 : 8);
            if (crit) InputManager.vibrate(0, 150, 0.8, 1.0); // Heavy rumble on crits
            
            this.spawnDamageNumber(this.eOriginalX, this.eOriginalY - 50, finalDmg, crit ? 0xffff00 : 0xffffff);
            if (AudioManager.isLoaded('puzzle_drop')) AudioManager.playSound('puzzle_drop');
            
            // Enemy Flash red
            this.enemySprite.tint = 0xff0000;
            setTimeout(() => this.enemySprite.tint = 0xffffff, 200);

            this.updateHealthBars();
            this.logMessage(crit ? `CRITICAL HIT! ${finalDmg} damage!` : `You deal ${finalDmg} damage!`);
            
            setTimeout(() => this.checkVictory(), 1000);
        });
    }

    private playerMagic(): void {
        this.turn = 'animating';

        // Determine available spells based on player level
        const level = this.config.player.level ?? 1;
        const spells = [
            { name: 'Fire', dmg: 15 + level * 3, cost: 5, color: 0xff4400 },
            { name: 'Ice', dmg: 12 + level * 2, cost: 4, color: 0x44aaff },
            { name: 'Lightning', dmg: 20 + level * 4, cost: 8, color: 0xffff00 },
        ].filter((_, i) => i < level); // Unlock spells with levels

        // Auto-pick strongest available spell
        const spell = spells[spells.length - 1];
        if (!spell) {
            this.logMessage('No spells available!');
            this.turn = 'player';
            return;
        }

        const mp = (this.config.player as any).mp ?? 99;
        if (mp < spell.cost) {
            this.logMessage('Not enough MP!');
            this.turn = 'player';
            return;
        }

        if ((this.config.player as any).mp !== undefined) {
            (this.config.player as any).mp -= spell.cost;
        }

        this.logMessage(`You cast ${spell.name}!`);
        // Overdrive battle bridge (IDEAS.md #3) — apply stagger damage multiplier if boss is staggered.
        // Wrapped in try/catch so a bridge failure never breaks core battle gameplay.
        let overdriveMultiplier = 1.0;
        try {
          overdriveMultiplier = this.overdriveBattle?.staggerManager.getDamageMultiplier() ?? 1.0;
        } catch (err) {
          console.error('[Overdrive] Stagger query error (non-fatal):', err);
        }
        this.animateLunge(this.playerSprite, this.pOriginalX, this.pOriginalY, 1, () => {
            const dmg = Math.floor((spell.dmg + Math.floor(Math.random() * 5)) * overdriveMultiplier);
            this.config.enemy.hp -= dmg;

            this.triggerShake(12);
            InputManager.vibrate(0, 200, 0.6, 0.9);

            this.spawnDamageNumber(this.eOriginalX, this.eOriginalY - 50, dmg, spell.color);
            if (AudioManager.isLoaded('puzzle_tetris')) AudioManager.playSound('puzzle_tetris', { volume: 0.3 });

            this.enemySprite.tint = spell.color;
            setTimeout(() => this.enemySprite.tint = 0xffffff, 400);

            this.updateHealthBars();
            this.logMessage(`${spell.name} deals ${dmg} damage!`);

            setTimeout(() => this.checkVictory(), 1000);
        });
    }

    private playerDefend(): void {
        // Brace: halve the next enemy hit. Uses the playerDefending flag that
        // existed unused since the scene was written; cleared when a hit lands.
        this.playerDefending = true;
        this.logMessage('You brace yourself! Next hit halved.');
        this.playerSprite.tint = 0x4488ff;
        setTimeout(() => this.playerSprite.tint = 0xffffff, 500);
        this.turn = 'animating';
        setTimeout(() => {
            this.turn = 'enemy';
        }, 800);
    }

    private playerUseItem(): void {
        // Simple item usage — heal potion
        const hp = this.config.player.hp;
        const maxHp = this.config.player.maxHp;
        const healAmount = Math.floor(maxHp * 0.3);

        if (hp >= maxHp) {
            this.logMessage('HP is already full!');
            this.turn = 'player';
            return;
        }

        this.config.player.hp = Math.min(maxHp, hp + healAmount);
        this.logMessage(`Used healing herb! Restored ${healAmount} HP.`);

        // Green flash on player
        this.playerSprite.tint = 0x44ff44;
        setTimeout(() => this.playerSprite.tint = 0xffffff, 500);

        this.spawnDamageNumber(this.pOriginalX, this.pOriginalY - 50, healAmount, 0x44ff44);
        if (AudioManager.isLoaded('menu_select')) AudioManager.playSound('menu_select', { volume: 0.3 });

        this.updateHealthBars();

        // End turn after item use
        this.turn = 'animating';
        setTimeout(() => {
            this.turn = 'enemy';
        }, 800);
    }

    private enemyAttack(): void {
        // AI pattern selection based on enemy HP ratio
        const hpRatio = this.config.enemy.hp / this.config.enemy.maxHp;
        const roll = Math.random();

        if (hpRatio < 0.3 && roll < 0.3) {
            // Desperate: strong attack when low HP
            this.enemySpecialAttack(1.5);
        } else if (roll < 0.15) {
            // Defend (reduce next incoming damage)
            this.enemyDefend();
        } else if (roll < 0.25 && this.config.enemy.maxHp > 20) {
            // Special attack (stronger enemies only)
            this.enemySpecialAttack(1.25);
        } else {
            // Normal attack
            this.enemyNormalAttack();
        }
    }

    private enemyNormalAttack(): void {
        this.logMessage(`Enemy attacks!`);
        
        this.animateLunge(this.enemySprite, this.eOriginalX, this.eOriginalY, -1, () => {
            let dmg = Math.max(1, this.config.enemy.atk - this.config.player.def);
            const blocked = this.playerDefending;
            if (blocked) {
                dmg = Math.max(1, Math.floor(dmg / 2));
                this.playerDefending = false;
            }
            this.config.player.hp -= dmg;

            this.triggerShake(10);
            InputManager.vibrate(0, 200, 0.5, 0.8); // Medium rumble on taking damage
            
            this.spawnDamageNumber(this.pOriginalX, this.pOriginalY - 50, dmg, 0xff4444);
            if (AudioManager.isLoaded('puzzle_lock')) AudioManager.playSound('puzzle_lock');

            this.playerSprite.tint = 0xff0000;
            setTimeout(() => this.playerSprite.tint = 0xffffff, 200);

            this.updateHealthBars();
            this.logMessage(blocked ? `Blocked! Enemy deals only ${dmg} damage!` : `Enemy deals ${dmg} damage!`);
            
            setTimeout(() => this.checkVictory(true), 1000);
        });
    }

    private enemySpecialAttack(multiplier: number): void {
        this.logMessage(`Enemy uses SPECIAL ATTACK!`);

        this.animateLunge(this.enemySprite, this.eOriginalX, this.eOriginalY, -1, () => {
            const baseDmg = Math.max(1, this.config.enemy.atk - this.config.player.def);
            let dmg = Math.floor(baseDmg * multiplier);
            if (this.playerDefending) {
                dmg = Math.max(1, Math.floor(dmg / 2));
                this.playerDefending = false;
            }
            this.config.player.hp -= dmg;

            this.triggerShake(15);
            InputManager.vibrate(0, 400, 0.8, 1.0);

            this.spawnDamageNumber(this.pOriginalX, this.pOriginalY - 50, dmg, 0xff00ff);
            if (AudioManager.isLoaded('puzzle_tetris')) AudioManager.playSound('puzzle_tetris', { volume: 0.4 });

            this.playerSprite.tint = 0xff00ff;
            setTimeout(() => this.playerSprite.tint = 0xffffff, 300);

            this.updateHealthBars();
            this.logMessage(`Special attack deals ${dmg} damage!`);

            setTimeout(() => this.checkVictory(true), 1000);
        });
    }

    private enemyDefending = false;

    private enemyDefend(): void {
        this.logMessage(`Enemy takes a defensive stance!`);
        this.enemyDefending = true;

        this.enemySprite.tint = 0x4488ff;
        setTimeout(() => this.enemySprite.tint = 0xffffff, 500);

        this.updateHealthBars();
        this.turn = 'player';
    }

    private checkVictory(wasEnemyTurn: boolean = false): void {
        if (this.config.enemy.hp <= 0) {
            this.logMessage("VICTORY! Enemy defeated.");
            this.enemySprite.alpha = 0.5;
            this.enemySprite.rotation = Math.PI / 2;
            AchievementManager.incrementStat('battlesWon');
            if (AudioManager.isLoaded('puzzle_levelup')) AudioManager.playSound('puzzle_levelup');
            setTimeout(() => this.exitBattle(), 2000);
        } else if (this.config.player.hp <= 0) {
            this.logMessage("DEFEAT... You collapse.");
            this.playerSprite.alpha = 0.5;
            this.playerSprite.rotation = -Math.PI / 2;
            if (AudioManager.isLoaded('puzzle_gameover')) AudioManager.playSound('puzzle_gameover');
            setTimeout(() => this.exitBattle(), 2000);
        } else {
            this.turn = wasEnemyTurn ? 'player' : 'enemy';
        }
    }

    private flee(): void {
        this.turn = 'animating';
        this.logMessage("Got away safely!");
        setTimeout(() => this.exitBattle(), 1000);
    }

    private exitBattle(): void {
        // Return to map music
        AudioManager.stopAllMusic();
        if (AudioManager.isLoaded('menu_music')) {
            AudioManager.playMusic('menu_music', { volume: 0.4 });
        }
        StateManager.pop();
    }
}
