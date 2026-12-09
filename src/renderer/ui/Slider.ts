import { EventEmitter } from 'eventemitter3';
import { Container, Graphics, Text as PIXIText, TextStyle, FederatedPointerEvent } from 'pixi.js';

/**
 * Slider — GWEN/TWL-style range control.
 *
 * WHY: The `ui/` toolkit had Button/Checkbox/Dropdown/Label/Panel/TextInput/Tooltip but
 * no continuous range control, which every settings + editor surface needs (volume,
 * gravity, opacity, zoom, difficulty). Follows the exact `Button` convention:
 * EventEmitter + `readonly container` + `Required<Style>` + `draw()` + `setupEvents()`.
 *
 * ALT CONSIDERED: a discrete stepper (NumberSpinner) — better for exact values, but a
 * Slider is the primary continuous affordance and pairs with keyboard arrows for
 * precision. A NumberSpinner can wrap this later.
 */
export interface SliderEvents {
  /** Fires continuously while dragging / stepping (value already updated). */
  'change': (value: number) => void;
  /** Fires once when a drag/press interaction completes. */
  'commit': (value: number) => void;
}

export interface SliderStyle {
  width: number;
  height: number;
  min: number;
  max: number;
  step: number;
  trackColor: number;
  trackColorFilled: number;
  thumbColor: number;
  thumbColorHover: number;
  thumbRadius: number;
  borderColor: number;
  borderWidth: number;
  showValue: boolean;
  textColor: number;
  fontSize: number;
  fontFamily: string;
}

const DEFAULT_SLIDER_STYLE: Required<SliderStyle> = {
  width: 220,
  height: 24,
  min: 0,
  max: 100,
  step: 1,
  trackColor: 0x2a2a2a,
  trackColorFilled: 0x3a7bd5,
  thumbColor: 0xd0d0d0,
  thumbColorHover: 0xffffff,
  thumbRadius: 10,
  borderColor: 0x666666,
  borderWidth: 2,
  showValue: true,
  textColor: 0xffffff,
  fontSize: 14,
  fontFamily: 'Arial',
};

export class Slider extends EventEmitter<SliderEvents> {
  readonly container: Container;
  private background: Graphics;
  private valueLabel: PIXIText;
  private style: Required<SliderStyle>;

  private _value: number;
  private _enabled = true;
  private _hovered = false;
  private _dragging = false;

  constructor(value: number, style?: Partial<SliderStyle>) {
    super();
    this.style = { ...DEFAULT_SLIDER_STYLE, ...style };
    // Clamp the seed value into [min, max] so a bad seed never breaks the track math.
    this._value = this.clamp(this.snap(value));

    this.container = new Container();
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';

    this.background = new Graphics();
    this.container.addChild(this.background);

    this.valueLabel = new PIXIText({
      text: '',
      style: new TextStyle({
        fontSize: this.style.fontSize,
        fontFamily: this.style.fontFamily,
        fill: this.style.textColor,
      }),
    });
    this.valueLabel.anchor.set(0.5);
    // Value readout sits centered in the track; hidden entirely when showValue is false.
    this.valueLabel.x = this.style.width / 2;
    this.valueLabel.y = this.style.height / 2;
    this.valueLabel.visible = this.style.showValue;
    this.container.addChild(this.valueLabel);

    this.draw();
    this.setupEvents();
  }

  // ---- public API -------------------------------------------------------------

  get value(): number {
    return this._value;
  }

  set value(v: number) {
    const next = this.clamp(this.snap(v));
    if (next === this._value) return;
    this._value = next;
    this.draw();
    this.emit('change', this._value);
  }

  get enabled(): boolean {
    return this._enabled;
  }

  set enabled(v: boolean) {
    this._enabled = v;
    this.container.eventMode = v ? 'static' : 'none';
    this.container.cursor = v ? 'pointer' : 'default';
    this.draw();
  }

  /** Programmatic min/max/step update; re-clamps the current value into range. */
  setRange(min: number, max: number, step = this.style.step): void {
    this.style.min = min;
    this.style.max = Math.max(min, max);
    this.style.step = Math.max(0.0001, step);
    this._value = this.clamp(this.snap(this._value));
    this.draw();
  }

  destroy(): void {
    this.removeAllListeners();
    this.container.destroy({ children: true });
  }

  // ---- internals --------------------------------------------------------------

  /** Quantize to the nearest step so keyboard/drag values are clean multiples. */
  private snap(v: number): number {
    const { min, step } = this.style;
    return min + Math.round((v - min) / step) * step;
  }

  private clamp(v: number): number {
    return Math.min(this.style.max, Math.max(this.style.min, v));
  }

  /** Map a container-local x pixel to a value across the track. */
  private valueFromX(x: number): number {
    const t = Math.min(1, Math.max(0, x / this.style.width));
    return this.style.min + t * (this.style.max - this.style.min);
  }

  private draw(): void {
    const s = this.style;
    const g = this.background;
    g.clear();

    const trackY = s.height / 2 - 3;
    const trackH = 6;

    // Track (unfilled).
    g.roundRect(0, trackY, s.width, trackH, trackH / 2);
    g.fill({ color: s.trackColor });

    // Filled portion up to the current value.
    const frac = (this._value - s.min) / (s.max - s.min || 1);
    const filledW = frac * s.width;
    if (filledW > 0) {
      g.roundRect(0, trackY, filledW, trackH, trackH / 2);
      g.fill({ color: s.trackColorFilled });
    }

    // Border around the whole track.
    g.roundRect(0, trackY, s.width, trackH, trackH / 2);
    g.stroke({ width: s.borderWidth, color: s.borderColor });

    // Thumb.
    const thumbX = filledW;
    g.circle(thumbX, s.height / 2, s.thumbRadius);
    g.fill({ color: this._hovered || this._dragging ? s.thumbColorHover : s.thumbColor });
    g.circle(thumbX, s.height / 2, s.thumbRadius);
    g.stroke({ width: s.borderWidth, color: s.borderColor });

    if (s.showValue) {
      // Round to step precision to avoid long float tails in the readout.
      const decimals = s.step >= 1 ? 0 : Math.min(2, Math.ceil(-Math.log10(s.step)));
      this.valueLabel.text = this._value.toFixed(decimals);
    }
  }

  private setupEvents(): void {
    this.container.on('pointerover', () => {
      if (!this._enabled) return;
      this._hovered = true;
      this.draw();
    });

    this.container.on('pointerout', () => {
      if (!this._enabled) return;
      this._hovered = false;
      this.draw();
    });

    this.container.on('pointerdown', (e: FederatedPointerEvent) => {
      if (!this._enabled) return;
      e.stopPropagation();
      this._dragging = true;
      this.updateFromPointer(e);
    });

    // Global move/up while dragging so the thumb tracks even outside the track bounds.
    // PixiJS `globalpointermove`/`globalpointerup` fire regardless of hit-area bounds,
    // so we don't need to reach for `container.stage` (not typed on Container in v8).
    const move = (e: FederatedPointerEvent) => {
      if (!this._dragging) return;
      this.updateFromPointer(e);
    };
    const up = () => {
      if (!this._dragging) return;
      this._dragging = false;
      this.draw();
      this.emit('commit', this._value);
    };
    this.container.on('globalpointermove', move);
    this.container.on('globalpointerup', up);
    this.container.on('globalpointerupoutside', up);
  }

  private updateFromPointer(e: FederatedPointerEvent): void {
    const local = this.container.toLocal(e.global);
    const next = this.clamp(this.snap(this.valueFromX(local.x)));
    if (next !== this._value) {
      this._value = next;
      this.draw();
      this.emit('change', this._value);
    }
  }
}
