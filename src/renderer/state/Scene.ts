import { Container, Application } from 'pixi.js';
import type { State, StateManagerClass } from './StateManager';
import { TweenManager } from '../../shared/Tween';
import { Camera } from '../graphics/Camera';

export interface SceneConfig {
  name: string;
  app: Application;
  camera?: Camera;
}

export abstract class Scene<T extends SceneConfig = SceneConfig> implements State {
  readonly name: string;
  protected app: Application;
  protected camera: Camera | null = null;
  protected container: Container;
  protected _paused: boolean = false;
  protected config: T;
  protected manager!: StateManagerClass;

  constructor(config: T) {
    this.name = config.name;
    this.app = config.app;
    this.camera = config.camera ?? null;
    this.config = config;
    this.container = new Container();
    this.container.label = config.name;
  }

  async onEnter(): Promise<void> {
    this.app.stage.addChild(this.container);
    // Render scene layers above the world (see Game.ts worldContainer zIndex=0).
    this.container.zIndex = 10;
    await this.create();
  }

  async onExit(): Promise<void> {
    // Remove from the stage FIRST: a throwing destroy() used to strand the
    // scene on screen forever (world pause "Quit to Menu" saved, popped,
    // and stayed visible because removal never ran).
    this.container.removeFromParent();
    try {
      await this.destroy();
    } catch (e) {
      console.warn(`[Scene] destroy() failed for ${this.name}:`, e);
    }
    this.container.destroy({ children: true });
  }

  onPause(): void {
    this._paused = true;
    this.container.visible = false;
  }

  onResume(): void {
    this._paused = false;
    this.container.visible = true;
  }

  update(dt: number): void {
    if (this._paused) return;
    TweenManager.update(dt);
    this.onUpdate(dt);
  }

  render(): void {
    if (this._paused) return;
    this.onRender();
  }

  onResize(width: number, height: number): void {
    // width/height are getters from app.screen, no need to set them
    this.container.label = this.name;
  }

  public abstract create(): void | Promise<void>;

  protected abstract onUpdate(dt: number): void;

  protected onRender(): void {}

  protected async destroy(): Promise<void> {}

  get paused(): boolean {
    return this._paused;
  }

  get stage(): Container {
    return this.container;
  }

  get width(): number {
    return this.app.screen.width;
  }

  get height(): number {
    return this.app.screen.height;
  }

  get centerX(): number {
    return this.width / 2;
  }

  get centerY(): number {
    return this.height / 2;
  }
}
