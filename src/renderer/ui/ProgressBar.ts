import { Container, Graphics, Text as PIXIText, TextStyle } from 'pixi.js';

/**
 * ProgressBar — GWEN/TWL-style read-only progress/health/level meter.
 *
 * WHY: The HUD and editors need a visual meter (HP, XP, load progress, level fill)
 * distinct from a Slider (which is interactive). ProgressBar is intentionally
 * non-interactive (eventMode 'none') so it never steals pointer events from
 * surrounding widgets.
 *
 * ALT CONSIDERED: reusing Slider with enabled=false — but Slider's thumb/track
 * affordances imply interactivity and it emits change events; a dedicated passive
 * meter is clearer and cheaper.
 */
export interface ProgressBarStyle {
  width: number;
  height: number;
  min: number;
  max: number;
  backgroundColor: number;
  fillColor: number;
  fillTextColor: number;
  borderColor: number;
  borderWidth: number;
  borderRadius: number;
  showLabel: boolean;
  labelFormat: (value: number, max: number) => string;
  fontSize: number;
  fontFamily: string;
  textColor: number;
}

const DEFAULT_PROGRESS_STYLE: Required<ProgressBarStyle> = {
  width: 220,
  height: 18,
  min: 0,
  max: 100,
  backgroundColor: 0x2a2a2a,
  fillColor: 0x3a7bd5,
  fillTextColor: 0xffffff,
  borderColor: 0x666666,
  borderWidth: 2,
  borderRadius: 6,
  showLabel: true,
  labelFormat: (v, max) => `${Math.round(v)} / ${Math.round(max)}`,
  fontSize: 12,
  fontFamily: 'Arial',
  textColor: 0xffffff,
};

export class ProgressBar {
  readonly container: Container;
  private background: Graphics;
  private label: PIXIText;
  private style: Required<ProgressBarStyle>;
  private _value: number;

  constructor(value: number, style?: Partial<ProgressBarStyle>) {
    this.style = { ...DEFAULT_PROGRESS_STYLE, ...style };
    this._value = this.clamp(value);

    this.container = new Container();
    // Passive: the meter never captures pointer events.
    this.container.eventMode = 'none';

    this.background = new Graphics();
    this.container.addChild(this.background);

    this.label = new PIXIText({
      text: '',
      style: new TextStyle({
        fontSize: this.style.fontSize,
        fontFamily: this.style.fontFamily,
        fill: this.style.textColor,
      }),
    });
    this.label.anchor.set(0.5);
    this.label.x = this.style.width / 2;
    this.label.y = this.style.height / 2;
    this.label.visible = this.style.showLabel;
    this.container.addChild(this.label);

    this.draw();
  }

  get value(): number {
    return this._value;
  }

  set value(v: number) {
    this._value = this.clamp(v);
    this.draw();
  }

  /** Update min/max and re-clamp the current value. */
  setRange(min: number, max: number): void {
    this.style.min = min;
    this.style.max = Math.max(min, max);
    this._value = this.clamp(this._value);
    this.draw();
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }

  private clamp(v: number): number {
    return Math.min(this.style.max, Math.max(this.style.min, v));
  }

  private draw(): void {
    const s = this.style;
    const g = this.background;
    g.clear();

    // Track.
    g.roundRect(0, 0, s.width, s.height, s.borderRadius);
    g.fill({ color: s.backgroundColor });

    // Fill (clamped so it never exceeds the track).
    const frac = (this._value - s.min) / (s.max - s.min || 1);
    const fillW = frac * s.width;
    if (fillW > 0) {
      g.roundRect(0, 0, fillW, s.height, s.borderRadius);
      g.fill({ color: s.fillColor });
    }

    // Border.
    g.roundRect(0, 0, s.width, s.height, s.borderRadius);
    g.stroke({ width: s.borderWidth, color: s.borderColor });

    if (s.showLabel) {
      this.label.text = s.labelFormat(this._value, s.max);
    }
  }
}
