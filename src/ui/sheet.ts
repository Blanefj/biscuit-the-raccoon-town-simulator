import { Container, Graphics, type Application } from 'pixi.js';
import { POSES, type Mood, type Pose } from '../sim/poses';
import { BiscuitView } from '../render/biscuit';
import { mix, C } from '../render/palette';
import { Pen } from '../render/pen';

export const POSE_NAMES: Record<Pose, string> = {
  idle: 'Standing', walk: 'Walking', sit: 'Sitting', sleep: 'Asleep', eat: 'Eating', fish: 'Fishing',
  read: 'Reading', sniff: 'Sniffing', cheer: 'Delighted', wave: 'Waving', stargaze: 'Stargazing', shelter: 'Sheltering',
  run: 'Chasing', scurry: 'Caught in rain', chat: 'Chatting', sip: 'Sipping', dig: 'Rummaging', dance: 'Dancing', peer: 'Investigating', toss: 'Throwing',
};

/** Checkpoint tool: every pose at once, with one large Biscuit you can turn around. */
export class CharacterSheet {
  readonly root = new Container({ visible: false });
  mood: Mood = 'content';
  pose: Pose = 'idle';
  private back = new Graphics();
  private hero = new BiscuitView(1);
  private heading = Math.PI / 2;
  private gait = 0;
  private spin = 0;
  private cells = POSES.map((pose) => ({ pose, view: new BiscuitView(1), x: 0, y: 0, w: 0, h: 0 }));
  private heroBox = { x: 0, y: 0, w: 0, h: 0 };
  private dragging = false;

  constructor(private app: Application, private labels: HTMLElement, private onPick: () => void) {
    this.root.addChild(this.back, this.hero.root, ...this.cells.map((c) => c.view.root));
    for (const c of this.cells) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      b.innerHTML = `<span>${POSE_NAMES[c.pose]}</span>`;
      b.addEventListener('click', () => { this.pose = c.pose; this.mark(); this.onPick(); });
      labels.append(b);
    }
    const canvas = app.canvas;
    canvas.addEventListener('pointerdown', () => { this.dragging = this.root.visible; });
    addEventListener('pointerup', () => { this.dragging = false; });
    canvas.addEventListener('pointermove', (e) => { if (this.dragging) this.heading -= e.movementX * 0.012; });
    this.mark();
  }

  get visible(): boolean { return this.root.visible; }
  set visible(v: boolean) { this.root.visible = v; this.labels.hidden = !v; if (v) this.layout(); }
  turn(by: number): void { this.spin += by; }

  private mark(): void {
    [...this.labels.children].forEach((el, i) => el.setAttribute('aria-pressed', String(this.cells[i]!.pose === this.pose)));
  }

  layout(): void {
    const { width: w, height: h } = this.app.screen;
    const top = document.querySelector('#views')!.getBoundingClientRect().bottom + 6;
    const bottom = h - document.querySelector('#bar')!.getBoundingClientRect().top + 10;
    const room = h - top - bottom;
    const wide = w > 760;
    this.heroBox = wide ? { x: 0, y: top, w: w * 0.34, h: room } : { x: 0, y: top - 14, w, h: room * 0.27 };
    const cols = wide ? 5 : 4;
    const rows = Math.ceil(this.cells.length / cols);
    const gx = wide ? w * 0.34 : 10;
    const gy = wide ? top : top + room * 0.27;
    const cw = (w - gx - (wide ? 28 : 10)) / cols;
    const ch = (wide ? room : room * 0.73) / rows;
    this.cells.forEach((c, i) => {
      Object.assign(c, { x: gx + (i % cols) * cw, y: gy + Math.floor(i / cols) * ch, w: cw, h: ch });
      c.view.root.position.set(c.x + cw / 2, c.y + ch - 44);
      c.view.root.scale.set(Math.min((ch - 48) / 120, cw / (c.pose === 'fish' ? 150 : 104)));
      Object.assign((this.labels.children[i] as HTMLElement).style, { left: `${c.x + 4}px`, top: `${c.y + 4}px`, width: `${cw - 8}px`, height: `${ch - 8}px` });
    });
    const b = this.heroBox;
    this.hero.root.scale.set(Math.min((b.h - 30) / 128, b.w / 150));
    this.hero.root.position.set(b.x + b.w / 2, b.y + b.h * (wide ? 0.5 : 1) + (wide ? 50 * this.hero.root.scale.y : -14));
    const p = new Pen(this.back.clear());
    p.rect(0, 0, w, h, C.grass);
    if (wide) p.rect(0, 0, w * 0.34, h, C.water); else p.rect(0, 0, w, b.y + b.h, C.water);
    const s = this.hero.root.scale.x;
    p.oval(this.hero.root.x, this.hero.root.y, 58 * s, 15 * s, C.waterLight);
    for (const c of this.cells) p.oval(c.view.root.x, c.view.root.y, Math.min(cw * 0.342, 46 * c.view.root.scale.x), 9 * c.view.root.scale.x, mix(C.grass, C.grassLight, 0.9));
  }

  update(dt: number): void {
    const step = this.spin * (1 - Math.exp(-dt * 8));
    this.spin -= step;
    this.heading += step;
    this.gait += dt * 58;
    this.hero.update(dt, this.pose, this.mood, this.heading, this.gait);
    for (const c of this.cells) {
      const face = ['walk', 'fish', 'sniff', 'run', 'scurry', 'dig', 'toss', 'peer'].includes(c.pose) ? 0.25 : Math.PI / 2 - 0.25;
      c.view.update(dt, c.pose, this.mood, face, this.gait);
    }
  }
}
