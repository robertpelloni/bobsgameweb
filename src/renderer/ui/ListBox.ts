import { EventEmitter } from 'eventemitter3';
import { Container, Graphics, Text as PIXIText, TextStyle, FederatedPointerEvent, FederatedWheelEvent } from 'pixi.js';

/**
 * ListBox — GWEN/TWL-style scrollable, selectable list.
 *
 * WHY: Editors (Custom Game Rule Editor, Map/World editors, Sprite Studio) all need a
 * scrollable picker (template list, palette, entity list, layer list). Building it
 * per-editor duplicated clip-mask + scrollbar + selection logic; centralizing it here
 * is the "combine redundant code paths" cleanup the editors benefit from.
 *
 * ALT CONSIDERED: reuse Dropdown's popup — but Dropdown collapses on select and is
 * for pick-one; ListBox is a persistent multi-item surface with keyboard-free scrolling
 * and an always-visible selection highlight.
 */
export interface ListBoxEvents {
  'select': (index: number, item: string) => void;
  'activate': (index: number, item: string) => void; // double-click / Enter
}

export interface ListBoxStyle {
  width: number;
  height: number;
  rowHeight: number;
  backgroundColor: number;
  rowColor: number;
  rowColorHover: number;
  rowColorSelected: number;
  textColor: number;
  textColorSelected: number;
  borderColor: number;
  borderWidth: number;
  fontSize: number;
  fontFamily: string;
  scrollbarWidth: number;
  scrollbarColor: number;
}

const DEFAULT_LISTBOX_STYLE: Required<ListBoxStyle> = {
  width: 240,
  height: 180,
  rowHeight: 26,
  backgroundColor: 0x1e1e1e,
  rowColor: 0x1e1e1e,
  rowColorHover: 0x333333,
  rowColorSelected: 0x3a7bd5,
  textColor: 0xdddddd,
  textColorSelected: 0xffffff,
  borderColor: 0x666666,
  borderWidth: 2,
  fontSize: 14,
  fontFamily: 'Arial',
  scrollbarWidth: 8,
  scrollbarColor: 0x555555,
};

export class ListBox extends EventEmitter<ListBoxEvents> {
  readonly container: Container;
  private clip: Graphics; // clip mask for the visible rows window
  private rowsContainer: Container;
  private rows: { bg: Graphics; text: PIXIText; index: number }[] = [];
  private scrollbar: Graphics;
  private style: Required<ListBoxStyle>;

  private _items: string[] = [];
  private _selectedIndex = -1;
  private _scroll = 0; // pixel scroll offset (>=0)

  constructor(items: string[] = [], style?: Partial<ListBoxStyle>) {
    super();
    this.style = { ...DEFAULT_LISTBOX_STYLE, ...style };

    this.container = new Container();
    this.container.eventMode = 'static';

    // Clip mask: rows outside [0, height] are hidden to fake a scroll viewport.
    this.clip = new Graphics();
    this.clip.rect(0, 0, this.style.width, this.style.height);
    this.clip.fill({ color: 0xffffff });

    this.rowsContainer = new Container();
    this.rowsContainer.mask = this.clip;
    this.container.addChild(this.clip);
    this.container.addChild(this.rowsContainer);

    this.scrollbar = new Graphics();
    this.container.addChild(this.scrollbar);

    this.setItems(items);
    this.setupEvents();
  }

  get items(): string[] {
    return this._items;
  }

  get selectedIndex(): number {
    return this._selectedIndex;
  }

  setItems(items: string[]): void {
    this._items = items.slice();
    this._selectedIndex = Math.min(this._selectedIndex, this._items.length - 1);
    this._scroll = 0;
    this.rebuild();
  }

  select(index: number): void {
    if (index < 0 || index >= this._items.length) return;
    this._selectedIndex = index;
    this.rebuild();
  }

  destroy(): void {
    this.removeAllListeners();
    this.container.destroy({ children: true });
  }

  // ---- internals --------------------------------------------------------------

  private rebuild(): void {
    const s = this.style;
    // Clear previous row visuals.
    for (const r of this.rows) {
      r.bg.destroy();
      r.text.destroy();
    }
    this.rows = [];

    const visibleRows = Math.ceil(s.height / s.rowHeight);

    for (let i = 0; i < this._items.length; i++) {
      const y = i * s.rowHeight - this._scroll;

      const bg = new Graphics();
      bg.rect(0, y, s.width - s.scrollbarWidth, s.rowHeight);
      bg.fill({ color: i === this._selectedIndex ? s.rowColorSelected : s.rowColor });
      bg.eventMode = 'static';
      bg.cursor = 'pointer';

      const text = new PIXIText({
        text: this._items[i],
        style: new TextStyle({
          fontSize: s.fontSize,
          fontFamily: s.fontFamily,
          fill: i === this._selectedIndex ? s.textColorSelected : s.textColor,
        }),
      });
      text.x = 8;
      text.y = y + s.rowHeight / 2;
      text.anchor.set(0, 0.5);

      // Per-row hit targets (only meaningful when within the viewport).
      const idx = i;
      bg.on('pointerover', () => {
        if (idx !== this._selectedIndex) {
          bg.clear();
          bg.rect(0, y, s.width - s.scrollbarWidth, s.rowHeight);
          bg.fill({ color: s.rowColorHover });
        }
      });
      bg.on('pointerout', () => {
        if (idx !== this._selectedIndex) {
          bg.clear();
          bg.rect(0, y, s.width - s.scrollbarWidth, s.rowHeight);
          bg.fill({ color: s.rowColor });
        }
      });
      bg.on('pointerdown', (e: FederatedPointerEvent) => {
        e.stopPropagation();
        this.select(idx);
        this.emit('select', idx, this._items[idx]);
      });
      bg.on('pointertap', () => {
        this.emit('activate', idx, this._items[idx]);
      });

      this.rowsContainer.addChild(bg);
      this.rowsContainer.addChild(text);
      this.rows.push({ bg, text, index: i });
    }

    void visibleRows; // reserved for future windowed rendering of very large lists
    this.drawScrollbar();
  }

  private drawScrollbar(): void {
    const s = this.style;
    const g = this.scrollbar;
    g.clear();
    g.rect(s.width - s.scrollbarWidth, 0, s.scrollbarWidth, s.height);
    g.fill({ color: 0x111111 });

    const contentH = this._items.length * s.rowHeight;
    if (contentH <= s.height) return; // no overflow -> no thumb

    const thumbH = Math.max(s.rowHeight, (s.height / contentH) * s.height);
    const maxScroll = contentH - s.height;
    const frac = maxScroll > 0 ? this._scroll / maxScroll : 0;
    const thumbY = frac * (s.height - thumbH);
    g.rect(s.width - s.scrollbarWidth, thumbY, s.scrollbarWidth, thumbH);
    g.fill({ color: s.scrollbarColor });
  }

  private setupEvents(): void {
    // Mouse-wheel scrolling over the list.
    this.container.on('wheel', (e: FederatedWheelEvent) => {
      const delta = e.deltaY ?? 0;
      this.scrollBy(delta * 0.5);
    });
  }

  private scrollBy(px: number): void {
    const s = this.style;
    const maxScroll = Math.max(0, this._items.length * s.rowHeight - s.height);
    this._scroll = Math.min(maxScroll, Math.max(0, this._scroll + px));
    this.rebuild();
  }
}
