import type { Graphics } from 'pixi.js';
import { Pen } from '../render/pen';
import { piece } from '../render/pieces';
import type { SimState } from '../sim/state';
import { alive, KIND_NAMES, KINDS, THINGS, thingOf, whenText, type Thing } from '../sim/things';

const NS = 'http://www.w3.org/2000/svg';
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
/** Draws with the same pen as the town, onto the card. */
class Ink {
  private points = '';
  private closed = true;
  readonly svg = document.createElementNS(NS, 'svg');
  constructor(box: string) { this.svg.setAttribute('viewBox', box); this.svg.setAttribute('aria-hidden', 'true'); }
  poly(flat: number[], closed: boolean): this { this.points = flat.map((v) => v.toFixed(2)).join(' '); this.closed = closed; return this; }
  private add(set: Record<string, string>): this {
    const el = document.createElementNS(NS, this.closed ? 'polygon' : 'polyline');
    for (const [k, v] of Object.entries({ points: this.points, ...set })) el.setAttribute(k, v);
    this.svg.append(el);
    return this;
  }
  fill({ color, alpha }: { color: number; alpha: number }): this { return this.add({ fill: hex(color), 'fill-opacity': String(alpha) }); }
  stroke({ width, color, alpha }: { width: number; color: number; alpha: number }): this { return this.add({ fill: 'none', stroke: hex(color), 'stroke-width': String(width), 'stroke-opacity': String(alpha), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); }
}
export function picture(draw: (p: Pen) => void, box: string): SVGSVGElement {
  const ink = new Ink(box);
  draw(new Pen(ink as unknown as Graphics));
  return ink.svg;
}
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const capital = (t: string): string => t[0]!.toUpperCase() + t.slice(1);

/** The museum on the card: a shelf for each sort of thing, with the gaps showing. */
export class Shelf {
  private shown = '';
  private picked = '';
  update(s: SimState): void {
    const m = s.growth.museum;
    $('museum-fold').hidden = m.since === null;
    if (m.since === null) return;
    const have = new Map(m.pieces.map((p) => [p.id, p]));
    const key = `${m.pieces.length} ${this.picked} ${m.home.length} ${m.given.length}`;
    if (key === this.shown) return;
    this.shown = key;
    $('museum-line').textContent = have.size ? `${have.size} of ${THINGS.length}, latest ${thingOf(m.pieces.at(-1)!.id).name}` : 'An empty room with a lot of shelves';
    $('museum').replaceChildren(...KINDS.flatMap((kind) => {
      const all = THINGS.filter((t) => t.kind === kind);
      const head = document.createElement('h3');
      head.textContent = `${KIND_NAMES[kind]}, ${all.filter((t) => have.has(t.id)).length} of ${all.length}`;
      const row = document.createElement('div');
      row.className = 'cabinet';
      row.append(...all.map((t) => this.tile(t, have.has(t.id), s)));
      const about = all.find((t) => t.id === this.picked);
      return about ? [head, row, this.label(about, s)] : [head, row];
    }));
  }
  private tile(t: Thing, here: boolean, s: SimState): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = here ? 'here' : 'gap';
    b.setAttribute('aria-label', here ? t.name : 'A gap');
    b.setAttribute('aria-pressed', String(t.id === this.picked));
    if (here) b.append(picture((p) => piece(p, t, false), '-11 -13 22 15'));
    b.addEventListener('click', () => { this.picked = this.picked === t.id ? '' : t.id; this.update(s); });
    return b;
  }
  private label(t: Thing, s: SimState): HTMLElement {
    const el = document.createElement('p');
    el.className = 'label';
    const piece = s.growth.museum.pieces.find((p) => p.id === t.id);
    const strong = document.createElement('b');
    const small = document.createElement('small');
    if (!piece) {
      strong.textContent = 'A gap';
      small.textContent = whenText(t);
      el.append(strong, small);
      return el;
    }
    strong.textContent = capital(t.name);
    const cm = s.growth.museum.best[t.id];
    small.textContent = `Day ${Math.floor(piece.hours / 24) + 1}${alive(t) ? ', his drawing. He let it go' : ''}${cm ? `. His longest is ${cm} cm` : ''}`;
    el.append(strong, `“${piece.words}”`, small);
    return el;
  }
}
