import { activity } from '../sim/activities';
import { foodName } from '../sim/mind';
import { NEEDS, type FoodId, type Need, type SimState } from '../sim/state';
import { place, type PlaceId } from '../sim/town';
import { villager, VILLAGERS } from '../sim/villagers';

const NEED_LABEL: Record<Need, string> = { hunger: 'Fed', energy: 'Rested', fun: 'Amused', social: 'Company', comfort: 'Cosy', curiosity: 'Curiosity' };
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** What he's up to, as a phrase that follows "Biscuit is". */
export function doingNow(s: SimState): string {
  const d = s.doing;
  if (!d) return 'between things';
  const act = activity(d.id);
  const label = d.who ? `chatting with ${villager(d.who).name}` : act.label;
  if (s.butterfly && d.id !== 'butterfly') return 'distracted by a butterfly';
  if (s.aside) return s.aside.pose === 'wave' ? 'saying hello' : 'stopping to smell a flower';
  if (d.stage === 'decide') return act.reflex ? label : 'making up his mind';
  if (d.stage === 'walk' && d.step === 0) {
    if (d.who) return `off to find ${villager(d.who).name}`;
    if (d.id === 'shelter') return 'running for cover';
    if (d.id === 'sleep') return 'heading home to bed';
    return `on his way: ${label}`;
  }
  if (d.id === 'sleep' && d.step === 0) return 'writing in his diary';
  return label;
}

export function bond(f: number): string {
  return f < 0.02 ? 'Not met yet' : f < 0.12 ? 'Acquaintance' : f < 0.35 ? 'Friendly' : f < 0.65 ? 'Good friend' : 'Best friend';
}
function when(s: SimState, hours: number): string {
  const days = Math.floor(s.hours / 24) - Math.floor(hours / 24);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}
function item(text: string, note: string): HTMLLIElement {
  const li = document.createElement('li');
  const a = document.createElement('span');
  const b = document.createElement('small');
  a.textContent = text;
  b.textContent = note;
  li.append(a, b);
  return li;
}

/** The card that opens when you click him. */
export class Card {
  private el = $('card');
  private bars = new Map<Need, HTMLElement>();
  private key = '';

  constructor(private onToggle: (open: boolean) => void) {
    for (const n of NEEDS) {
      const row = document.createElement('div');
      row.className = 'need';
      row.innerHTML = `<span>${NEED_LABEL[n]}</span><i role="meter" aria-valuemin="0" aria-valuemax="100" aria-label="${NEED_LABEL[n]}"><b></b></i>`;
      $('needs').append(row);
      this.bars.set(n, row.querySelector('i')!);
    }
    $('card-close').addEventListener('click', () => this.toggle(false));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });
  }
  get open(): boolean { return !this.el.hidden; }
  toggle(open = !this.open): void { if (open === this.open) return; this.el.hidden = !open; this.key = ''; this.onToggle(open); }

  update(s: SimState): void {
    if (!this.open) return;
    for (const n of NEEDS) {
      const bar = this.bars.get(n)!;
      const v = Math.round(s.needs[n] * 100);
      if (bar.getAttribute('aria-valuenow') === String(v)) continue;
      bar.setAttribute('aria-valuenow', String(v));
      const fill = bar.firstElementChild as HTMLElement;
      fill.style.width = `${v}%`;
      bar.classList.toggle('low', v < 30);
    }
    // Text only changes when something happens, so rebuild it only then.
    const now = doingNow(s);
    const key = `${now}|${s.body.mood}|${s.doing?.reason}|${s.memories.length}|${Math.floor(s.hours / 24)}|${VILLAGERS.map((v) => bond(s.friends[v.id])).join()}`;
    if (key === this.key) return;
    this.key = key;
    $('card-now').textContent = `${cap(now)}.`;
    $('card-mood').textContent = cap(s.body.mood);
    $('card-why').textContent = s.doing?.reason ?? '';
    const tempted = s.doing?.tempted ?? [];
    $('card-tempted').textContent = tempted.length ? `He also considered ${tempted.join(' and ')}.` : '';
    $('friends').replaceChildren(...VILLAGERS.map((v) => item(`${v.name}, ${v.job}`, bond(s.friends[v.id]))));

    const top = <K extends string>(love: Partial<Record<K, number>>): K | null => {
      const best = (Object.entries(love) as [K, number][]).sort((a, b) => b[1] - a[1])[0];
      return best && best[1] > 0.14 ? best[0] : null;
    };
    const spot = top<PlaceId>(s.placeLove);
    const food = top<FoodId>(s.foodLove);
    $('favourites').replaceChildren(item('Place', spot ? place(spot).name : 'Still deciding'), item('Food', food ? cap(foodName(food)) : 'Still tasting'));
    const recent = s.memories.slice(-4).reverse();
    $('memories').replaceChildren(...(recent.length ? recent.map((m) => item(m.text, when(s, m.hours))) : [item('Nothing remarkable yet.', '')]));
  }
}

/** Thought bubble pinned above his head. Timed in real seconds so it stays readable at any speed. */
export class Bubble {
  private el = $('thought');
  private seen = -1;
  private left = 0;
  private held = 0;
  update(dt: number, s: SimState, x: number, y: number): void {
    this.left -= dt;
    this.held += dt;
    if (s.thought.n !== this.seen && (this.held > 1.6 || this.left <= 0)) {
      this.seen = s.thought.n;
      this.el.textContent = s.thought.text;
      this.left = 5.5;
      this.held = 0;
    }
    const show = this.left > 0 && y > 40 && y < innerHeight + 40 && x > -40 && x < innerWidth + 40;
    this.el.classList.toggle('show', show);
    const half = this.el.offsetWidth / 2 + 8;
    const card = $('card');
    // Stay clear of the card when it sits to the side.
    const right = !card.hidden && innerWidth > 700 ? card.offsetLeft : innerWidth;
    const cx = Math.max(half, Math.min(right - half, x));
    this.el.style.translate = `calc(${cx}px - 50%) calc(${Math.max(y, 150)}px - 100%)`;
    this.el.style.setProperty('--tail', `${x - cx}px`);
  }
}
