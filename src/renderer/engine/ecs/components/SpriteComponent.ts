import { Component } from '../Component';
import { Sprite, AnimatedSprite, Texture } from 'pixi.js';

export class SpriteComponent extends Component {
    public readonly typeName = 'Sprite';
    public sprite: Sprite | AnimatedSprite | null = null;
    public assetId: string = '';
    public visible: boolean = true;
    public alpha: number = 1.0;
    // Render-only offset in px, applied by RenderSystem on top of the transform.
    // Lets a sprite draw displaced from its entity (e.g. door panels) without
    // moving the transform that collision/teleport systems rely on.
    public renderOffsetX: number = 0;
    public renderOffsetY: number = 0;
    
    // Animation support
    public animations: Map<string, Texture[]> = new Map();
    public currentAnimation: string = '';
}
