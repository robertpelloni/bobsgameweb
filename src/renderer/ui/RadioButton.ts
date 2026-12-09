import { EventEmitter } from 'eventemitter3';
import { Container, Graphics, Text as PIXIText, TextStyle } from 'pixi.js';

/**
 * RadioButton + RadioGroup — GWEN/TWL-style mutually-exclusive choice.
 *
 * WHY: Dropdown is good for many options but a RadioGroup is clearer for 2-5 visible
 * choices (e.g. Classic / Modern / Sprint mode, difficulty tier). A RadioGroup owns
 * selection so choosing one child deselects its siblings — the standard radio contract.
 *
 * DESIGN: RadioButton emits 'select'; RadioGroup subscribes to each child and enforces
 * single-selection, then re-emits 'change' with the chosen key. This keeps the buttons
 * dumb and the grouping logic in one place.
 */
export interface RadioEvents {
  'select': (key: string) => void;
}

export interface RadioButtonStyle {
  radius: number;
  dotColor: number;
  ringColor: number;
  ringColorSelected: number;
  textColor: number;
  fontSize: number;
  fontFamily: string;
  gap: number;
}

const DEFAULT_RADIO_STYLE: Required<RadioButtonStyle> = {
  radius: 9,
  dotColor: 0x3a7bd5,
  ringColor: 0x888888,
  ringColorSelected: 0x3a7bd5,
  textColor: 0xffffff,
  fontSize: 15,
  fontFamily: 'Arial',
  gap: 8,
};

export class RadioButton extends EventEmitter<RadioEvents> {
  readonly container: Container;
  private ring: Graphics;
  private label: PIXIText;
  private style: Required<RadioButtonStyle>;
  readonly key: string;
  private _selected = false;

  constructor(key: string, text: string, style?: Partial<RadioButtonStyle>) {
    super();
    this.key = key;
    this.style = { ...DEFAULT_RADIO_STYLE, ...style };

    this.container = new Container();
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';

    this.ring = new Graphics();
    this.container.addChild(this.ring);

    this.label = new PIXIText({
      text,
      style: new TextStyle({
        fontSize: this.style.fontSize,
        fontFamily: this.style.fontFamily,
        fill: this.style.textColor,
      }),
    });
    this.label.anchor.set(0, 0.5);
    this.label.x = this.style.radius * 2 + this.style.gap;
    this.label.y = this.style.radius;
    this.container.addChild(this.label);

    this.draw();
    this.container.on('pointerdown', () => {
      this.selected = true;
      this.emit('select', this.key);
    });
    this.container.on('pointerover', () => {
      this.container.alpha = 0.85;
    });
    this.container.on('pointerout', () => {
      this.container.alpha = 1;
    });
  }

  get selected(): boolean {
    return this._selected;
  }

  /** Setting selected redraws; it does NOT emit 'select' (group drives that). */
  set selected(v: boolean) {
    this._selected = v;
    this.draw();
  }

  destroy(): void {
    this.removeAllListeners();
    this.container.destroy({ children: true });
  }

  private draw(): void {
    const s = this.style;
    const g = this.ring;
    g.clear();
    // Outer ring.
    g.circle(s.radius, s.radius, s.radius);
    g.stroke({ width: 2, color: this._selected ? s.ringColorSelected : s.ringColor });
    // Filled dot when selected.
    if (this._selected) {
      g.circle(s.radius, s.radius, s.radius * 0.5);
      g.fill({ color: s.dotColor });
    }
  }
}

export interface RadioGroupEvents {
  'change': (key: string) => void;
}

/**
 * RadioGroup — owns single-selection across its RadioButtons.
 */
export class RadioGroup extends EventEmitter<RadioGroupEvents> {
  readonly container: Container;
  private buttons: RadioButton[] = [];
  private _selectedKey: string | null = null;

  constructor() {
    super();
    this.container = new Container();
  }

  /** Add a radio option; returns the button for optional further styling. */
  add(key: string, text: string, style?: Partial<RadioButtonStyle>): RadioButton {
    const btn = new RadioButton(key, text, style);
    btn.container.y = this.buttons.length * (btn.container.height + 6);
    btn.on('select', (k) => this.select(k));
    this.buttons.push(btn);
    this.container.addChild(btn.container);
    return btn;
  }

  /** Select a key programmatically (does not re-emit 'change'). */
  select(key: string): void {
    this._selectedKey = key;
    for (const b of this.buttons) b.selected = b.key === key;
    this.emit('change', key);
  }

  get selectedKey(): string | null {
    return this._selectedKey;
  }

  destroy(): void {
    for (const b of this.buttons) b.destroy();
    this.removeAllListeners();
    this.container.destroy({ children: true });
  }
}
