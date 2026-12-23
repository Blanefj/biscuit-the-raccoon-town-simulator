import { Graphics } from 'pixi.js';
import { onSlate, run, sense, type Stroke } from '../sim/code';
import type { SimState } from '../sim/state';
import { C } from './palette';

/** Where his programs draw, on the plaza in front of the well. */
export const CHALK = { x: 1120, y: 914 };
/** Lying on the ground, seen from the same height as everything else. */
const FLAT = 0.56;

/** The newest program, really running: it looks at the town and draws accordingly. */
export class ChalkView {
  readonly node = new Graphics();
  private key = '';
  private strokes: Stroke[] = [];
  private world = '';
  constructor() { this.node.position.set(CHALK.x, CHALK.y); }
  update(s: SimState): void {
    const p = onSlate(s.growth);
    this.node.visible = !!p;
    if (!p) return;
    const now = sense(s);
    const world = `${p.id}.${p.version}.${p.bug ? 1 : 0}.${p.touched}|${Object.values(now).join()}`;
    if (world !== this.world) { this.world = world; this.strokes = run(p.lines, now); }
    // It draws itself out when he has just finished, over a quarter of an hour of his time.
    const shown = Math.ceil(this.strokes.length * Math.min(1, (s.hours - p.touched) * 4));
    const d = s.doing;
    // He rubs the old one out as he starts on something new.
    const busy = d?.id === 'code' && d.stage === 'perform' && !p.bug;
    this.node.alpha = busy ? Math.max(0, 1 - (1 - d.left / d.total) * 4) : 1;
    const key = `${world}|${shown}`;
    if (key === this.key) return;
    this.key = key;
    this.node.clear();
    const part = this.strokes.slice(0, shown);
    // A dusty edge first, so that every colour shows up on the pale ground.
    for (const [width, alpha] of [[6, 0.28], [3, 0.95]] as const) for (const l of part) {
      const tint = width > 4 ? C.cream : C[l.chalk];
      if (l.dot) this.node.ellipse(l.x0, l.y0 * FLAT, width + 1, (width + 1) * FLAT).fill({ color: tint, alpha });
      else this.node.moveTo(l.x0, l.y0 * FLAT).lineTo(l.x1, l.y1 * FLAT).stroke({ width, color: tint, alpha, cap: 'round', join: 'round' });
    }
  }
}
