import { Scene } from '../state/Scene';
import { Text, TextStyle, Graphics } from 'pixi.js';
import {
  Button,
  Checkbox,
  Dropdown,
  TextInput,
  Slider,
  ProgressBar,
  RadioGroup,
  ListBox,
} from '../ui';

/**
 * WidgetGalleryScene — live showcase of the GWEN/TWL widget toolkit.
 *
 * WHY: The toolkit (Slider/ProgressBar/RadioButton/ListBox + the pre-existing
 * Button/Checkbox/Dropdown/TextInput) needs a surface that proves every control renders
 * AND interacts correctly before wiring them into production scenes/editors. This is
 * both a demo for players and the visual-QA harness for the toolkit. Reachable via the
 * `#widgets` deep-link (see Game.ts) so QA can screenshot it deterministically.
 *
 * DESIGN: Controls are grouped on a titled panel with a running event log so QA can see
 * events fire (not just pixels). The Slider drives the ProgressBar live to demonstrate
 * data flow across widgets. Keep this scene dependency-light: only `ui/*` + Scene.
 */
export class WidgetGalleryScene extends Scene {
  private eventLog: Text[] = [];
  private logLines = 0;
  private demoBar!: ProgressBar;

  async create(): Promise<void> {
    const W = this.app.screen.width;
    const H = this.app.screen.height;

    // Backdrop.
    const bg = new Graphics();
    bg.rect(0, 0, W, H);
    bg.fill({ color: 0x14161a });
    this.container.addChild(bg);

    // Title.
    const title = new Text({
      text: "GWEN / TWL Widget Toolkit",
      style: new TextStyle({ fontSize: 30, fontFamily: 'Arial', fill: 0xffffff, fontWeight: 'bold' }),
    });
    title.anchor.set(0.5, 0);
    title.x = W / 2;
    title.y = 18;
    this.container.addChild(title);

    const subtitle = new Text({
      text: "Buttons, inputs, sliders, meters, lists — the native-feeling control set",
      style: new TextStyle({ fontSize: 15, fontFamily: 'Arial', fill: 0x9aa4b2 }),
    });
    subtitle.anchor.set(0.5, 0);
    subtitle.x = W / 2;
    subtitle.y = 54;
    this.container.addChild(subtitle);

    this.buildControls();
    this.buildLog();

    // Back to dashboard.
    const back = new Button('← Omni-Dashboard', {
      width: 200,
      height: 44,
      fontSize: 16,
      backgroundColor: 0x2f3b4a,
    });
    back.container.x = 24;
    back.container.y = H - 68;
    back.on('click', () => {
      // Return to the menu via the scene manager (pops the gallery).
      void this.manager.pop();
    });
    this.container.addChild(back.container);
  }

  // ---- control grid ------------------------------------------------------------

  private buildControls(): void {
    const colX = 60;
    let y = 110;
    const gap = 64;
    const label = (t: string, x: number, yy: number, w = 240) => {
      const l = new Text({ text: t, style: new TextStyle({ fontSize: 13, fontFamily: 'Arial', fill: 0x7f8b99 }) });
      l.x = x;
      l.y = yy;
      this.container.addChild(l);
      void w;
    };

    // ---- Button ----
    label('Button', colX, y);
    const btn = new Button('Click Me', { width: 160, height: 40 });
    btn.container.x = colX;
    btn.container.y = y + 18;
    btn.on('click', () => this.log('Button: click'));
    this.container.addChild(btn.container);
    y += gap + 20;

    // ---- Checkbox ----
    label('Checkbox', colX, y);
    const cb = new Checkbox('Enable feature', false);
    cb.container.x = colX;
    cb.container.y = y + 18;
    cb.on('change', (v: boolean) => this.log(`Checkbox: ${v}`));
    this.container.addChild(cb.container);
    y += gap;

    // ---- TextInput ----
    label('TextInput', colX, y);
    const ti = new TextInput('Type here…', { width: 220, height: 40 });
    ti.container.x = colX;
    ti.container.y = y + 18;
    this.container.addChild(ti.container);
    y += gap + 10;

    // ---- Dropdown ----
    label('Dropdown', colX, y);
    const dd = new Dropdown(
      [
        { label: 'Classic', value: 'classic' },
        { label: 'Modern', value: 'modern' },
        { label: 'Sprint', value: 'sprint' },
        { label: 'Ultra', value: 'ultra' },
      ],
      'classic',
      { width: 220 },
    );
    dd.container.x = colX;
    dd.container.y = y + 18;
    dd.on('change', (value: string) => this.log(`Dropdown: ${value}`));
    this.container.addChild(dd.container);

    // ---- RIGHT COLUMN: continuous + meter + list ----
    const rX = W_SAFE(this.app.screen.width / 2 + 40);
    let ry = 110;

    label('Slider → ProgressBar', rX, ry);
    this.demoBar = new ProgressBar(50, { width: 300, max: 100 });
    this.demoBar.container.x = rX;
    this.demoBar.container.y = ry + 22;
    this.container.addChild(this.demoBar.container);

    const slider = new Slider(50, { width: 300, min: 0, max: 100, step: 1 });
    slider.container.x = rX;
    slider.container.y = ry + 52;
    slider.on('change', (v: number) => {
      this.demoBar.value = v;
    });
    slider.on('commit', (v: number) => this.log(`Slider: commit ${v}`));
    this.container.addChild(slider.container);
    ry += 130;

    // ---- RadioGroup ----
    label('RadioGroup', rX, ry);
    const rg = new RadioGroup();
    rg.container.x = rX;
    rg.container.y = ry + 20;
    rg.add('easy', 'Easy');
    rg.add('normal', 'Normal');
    rg.add('hard', 'Hard');
    rg.select('normal');
    rg.on('change', (k: string) => this.log(`RadioGroup: ${k}`));
    this.container.addChild(rg.container);
    ry += 140;

    // ---- ListBox ----
    label('ListBox (scrollable)', rX, ry);
    const lb = new ListBox(
      ['Map Browser', 'Sprite Studio', 'Event Sheets', 'Sequence Editor', 'World Database', 'Custom Game Rules', 'Tournament Manager', 'Audio Mixer'],
      { width: 320, height: 150 },
    );
    lb.container.x = rX;
    lb.container.y = ry + 20;
    lb.on('select', (i: number, item: string) => this.log(`ListBox: ${item}`));
    this.container.addChild(lb.container);
  }

  // ---- event log ---------------------------------------------------------------

  private buildLog(): void {
    const W = this.app.screen.width;
    const header = new Text({
      text: 'Events:',
      style: new TextStyle({ fontSize: 14, fontFamily: 'Arial', fill: 0x7f8b99, fontWeight: 'bold' }),
    });
    header.x = 60;
    header.y = this.app.screen.height - 220;
    this.container.addChild(header);
    void W;
  }

  /** Append a line to the on-screen event log (keeps the last 8 lines visible). */
  private log(msg: string): void {
    const line = new Text({
      text: `› ${msg}`,
      style: new TextStyle({ fontSize: 13, fontFamily: 'monospace', fill: 0x8fe388 }),
    });
    line.x = 60;
    line.y = this.app.screen.height - 198 + this.logLines * 18;
    this.container.addChild(line);
    this.eventLog.push(line);
    this.logLines++;
    if (this.eventLog.length > 8) {
      const old = this.eventLog.shift();
      old?.destroy();
      // Recompile positions so the log scrolls up one line.
      this.logLines = this.eventLog.length;
      this.eventLog.forEach((l, i) => {
        l.y = this.app.screen.height - 198 + i * 18;
      });
    }
  }

  onUpdate(_dt: number): void {
    // No per-frame animation needed; widgets are event-driven. The ProgressBar is
    // updated by the Slider's 'change' event in buildControls().
  }
}

/** Small helper: round to a stable column x (kept trivial + local to this scene). */
function W_SAFE(v: number): number {
  return Math.round(v);
}
