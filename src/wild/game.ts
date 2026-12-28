import type { FindKind } from '../sim/beyond';
import { FINDS } from '../sim/beyond';
import type { Pt } from '../sim/town';
import { BERRIES, blocked, BRAZIERS, CHEST, FIRE, LAND, MOSS, PAGES, RUIN, TREES } from './land';
import type { Quest, QuestId } from './quests';

export const KINDS = ['fox', 'otter', 'mole', 'crow'] as const;
export type HeroKind = (typeof KINDS)[number];
export const GOOD_AT: Record<HeroKind, string> = { fox: 'Light on their feet. Harder to notice.', otter: 'Tough. One more heart.', mole: 'A good nose. Finds one extra when picking.', crow: 'Quick. Covers more ground.' };
export const SKILLS = ['sneaking', 'spoon', 'cooking', 'voice'] as const;
export type Skill = (typeof SKILLS)[number];

/** What is kept on this device, and nowhere else. */
export interface Kept {
  v: 1; kind: HeroKind; x: number; y: number; hearts: number; coins: number;
  xp: Record<Skill, number>;
  berries: number; moss: number; pages: number; stew: number;
  /** Which bushes, and so on, have been picked, and on which town day. */
  picked: Record<string, number>;
  braziers: boolean[]; word: boolean; warden: boolean; chest: boolean; stone: boolean;
  bag: FindKind[];
  /** Things carried to the real town, waiting to turn up there. */
  sent: { kind: FindKind; at: number; hours: number } | null;
  quests: Partial<Record<QuestId, { key: string; got: number; done: boolean }>>;
}
export const newKept = (kind: HeroKind): Kept => ({ v: 1, kind, x: 2660, y: 1000, hearts: kind === 'otter' ? 6 : 5, coins: 0, xp: { sneaking: 0, spoon: 0, cooking: 0, voice: 0 }, berries: 0, moss: 0, pages: 0, stew: 0, picked: {}, braziers: [false, false, false], word: false, warden: false, chest: false, stone: false, bag: [], sent: null, quests: {} });
export function reopen(raw: string | null): Kept | null {
  try {
    const k = JSON.parse(raw ?? 'null') as Kept | null;
    if (!k || k.v !== 1 || !KINDS.includes(k.kind) || !Number.isFinite(k.x) || !Number.isFinite(k.y)) return null;
    const all = { ...newKept(k.kind), ...k };
    all.bag = all.bag.filter((b) => FINDS.includes(b));
    return all;
  } catch { return null; }
}
export const level = (xp: number): number => 1 + Math.floor(Math.sqrt(xp / 4));

export interface Beast extends Pt { id: number; home: Pt; hp: number; most: number; heading: number; warden: boolean; sees: number; asleep: number; hurt: number; wait: number; goal: Pt; rests: number; gone: boolean }
type Dice = () => number;
const far = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The hero, and what is in the woods. It has no idea what a screen is. */
export class Game {
  beasts: Beast[] = [];
  heading = Math.PI / 2;
  travelled = 0;
  walking = false;
  sneaking = false;
  /** Seconds left of each. */
  swing = 0; ouch = 0; ring = 0; hushIn = 0;
  private quietly = 0;
  private stuck = 0;
  said: string[] = [];
  constructor(readonly k: Kept, private dice: Dice = Math.random) {}

  get most(): number { return (this.k.kind === 'otter' ? 6 : 5) + Math.floor((level(this.k.xp.cooking) - 1) / 3); }
  get gateOpen(): boolean { return this.k.braziers.every(Boolean); }
  get pace(): number { return (this.k.kind === 'crow' ? 176 : 156) * (this.sneaking ? 0.5 : 1); }
  /** From how far off a mireling notices. */
  get noticed(): number { return 215 * (this.sneaking ? 0.42 : 1) * (this.k.kind === 'fox' ? 0.8 : 1) * Math.max(0.55, 1 - (level(this.k.xp.sneaking) - 1) * 0.06); }
  say(text: string): void { this.said.push(text); }
  learn(skill: Skill, by: number): void {
    const was = level(this.k.xp[skill]);
    this.k.xp[skill] += by;
    if (level(this.k.xp[skill]) > was) this.say(`${skill === 'spoon' ? 'Spoon fighting' : skill[0]!.toUpperCase() + skill.slice(1)} is now level ${was + 1}`);
  }

  /** So many mirelings as the real well calls for, and the warden until it has been beaten. */
  fill(n: number): void {
    const live = this.beasts.filter((b) => !b.warden);
    for (let i = live.length, tries = 0; i < n && tries < 400; tries++) {
      const p = { x: 2660 + this.dice() * 860, y: -60 + this.dice() * 1740 };
      if (blocked(p, false) || far(p, FIRE) < 330 || far(p, this.k) < 420 || (p.x > RUIN.x - 40 && p.y < RUIN.y + RUIN.h + 60)) continue;
      this.beasts.push(this.beast(p, false));
      i++;
    }
    if (!this.k.warden && !this.beasts.some((b) => b.warden)) this.beasts.push(this.beast({ x: 3210, y: 270 }, true));
  }
  private beast(p: Pt, warden: boolean): Beast {
    const hp = warden ? 8 : 2;
    return { ...p, id: Math.floor(this.dice() * 1e9), home: { ...p }, goal: { ...p }, hp, most: hp, heading: 1.5, warden, sees: 0, asleep: 0, hurt: 0, wait: 0, rests: this.dice() * 4, gone: false };
  }

  /** `way` is where the player is pushing, no longer than 1. */
  step(dt: number, way: Pt): void {
    const { k } = this;
    this.swing = Math.max(0, this.swing - dt); this.ouch = Math.max(0, this.ouch - dt); this.ring = Math.max(0, this.ring - dt); this.hushIn = Math.max(0, this.hushIn - dt);
    const push = Math.min(1, Math.hypot(way.x, way.y));
    this.walking = push > 0.08;
    if (this.walking) {
      const was = { x: k.x, y: k.y };
      this.heading = Math.atan2(way.y, way.x);
      this.slide(k, this.heading, this.pace * Math.max(0.45, push) * dt);
      const went = far(was, k);
      this.travelled += went;
      if (went < 0.02) this.walking = false;
    }
    let close = false;
    for (const b of this.beasts) { this.prowl(b, dt); if (!b.gone && b.asleep <= 0 && far(b, k) < 230) close = true; }
    this.beasts = this.beasts.filter((b) => !b.gone);
    // You get better at not being seen by not being seen.
    if (close && this.sneaking && this.walking && !this.beasts.some((b) => b.sees > 0)) { this.quietly += dt; if (this.quietly > 2) { this.quietly = 0; this.learn('sneaking', 1); } }
  }
  /** Straight on, or along whatever is in the way. */
  private slide(p: Pt, a: number, by: number): boolean {
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.4, -1.4]) {
      const to = { x: p.x + Math.cos(a + turn) * by * Math.cos(turn * 0.8), y: p.y + Math.sin(a + turn) * by * Math.cos(turn * 0.8) };
      if (!blocked(to, this.gateOpen)) { p.x = to.x; p.y = to.y; this.stuck = 0; return true; }
    }
    // Never shut in for good, wherever a new version of the woods puts a tree.
    if (p === this.k && ++this.stuck > 90 && blocked(p, this.gateOpen)) { p.x = FIRE.x + 70; p.y = FIRE.y + 10; this.stuck = 0; }
    return false;
  }
  private prowl(b: Beast, dt: number): void {
    const { k } = this;
    b.hurt = Math.max(0, b.hurt - dt); b.wait = Math.max(0, b.wait - dt);
    if (b.asleep > 0) { b.asleep -= dt; b.sees = 0; return; }
    const d = far(b, k);
    // They never go into town, and never near the fire.
    const safe = k.x < 2440 || far(k, FIRE) < 170 || (b.warden && !this.within(k));
    if (!safe && d < this.noticed * (b.sees > 0 ? 1.5 : 1)) b.sees = 2; else b.sees = Math.max(0, b.sees - dt);
    if (safe) b.sees = 0;
    if (b.sees > 0) {
      b.heading = Math.atan2(k.y - b.y, k.x - b.x);
      if (d > 34 && b.hurt < 0.25) this.creep(b, (b.warden ? 82 : 104) * dt);
      if (d < 44 && b.wait <= 0 && this.ouch <= 0) this.bitten(b);
      return;
    }
    b.rests -= dt;
    if (b.rests > 0) return;
    if (far(b, b.goal) < 14 || b.rests < -6) { b.rests = 1 + this.dice() * 3; b.goal = { x: b.home.x + (this.dice() - 0.5) * 220, y: b.home.y + (this.dice() - 0.5) * 160 }; return; }
    b.heading = Math.atan2(b.goal.y - b.y, b.goal.x - b.x);
    this.creep(b, 38 * dt);
  }
  private creep(b: Beast, by: number): void {
    const before = { x: b.x, y: b.y };
    this.slide(b, b.heading, by);
    if (b.x < 2440 || (b.warden && !this.within(b))) { b.x = before.x; b.y = before.y; }
  }
  private within(p: Pt): boolean { return p.x > RUIN.x && p.x < RUIN.x + RUIN.w && p.y > RUIN.y && p.y < RUIN.y + RUIN.h; }
  private bitten(b: Beast): void {
    const { k } = this;
    b.wait = 1.4;
    this.ouch = 1;
    k.hearts -= b.warden ? 2 : 1;
    this.slide(k, b.heading, 26);
    if (k.hearts > 0) return;
    const lost = Math.ceil(k.berries / 2);
    k.berries -= lost;
    Object.assign(k, { x: FIRE.x + 70, y: FIRE.y + 10, hearts: this.most });
    for (const x of this.beasts) { x.sees = 0; if (x.warden) { x.hp = x.most; x.x = x.home.x; x.y = x.home.y; } }
    this.say(`Everything went dark. You woke up by the fire${lost ? `, short of ${lost} ${lost === 1 ? 'berry' : 'berries'}` : ''}`);
  }

  /** One good swing with the spoon. Comes back with whatever it saw off. */
  hit(): Beast[] {
    if (this.swing > 0.12) return [];
    this.swing = 0.42;
    const down: Beast[] = [];
    const near = this.beasts.filter((b) => far(b, this.k) < 74).sort((a, b) => far(a, this.k) - far(b, this.k)).slice(0, 2);
    if (near[0]) this.heading = Math.atan2(near[0].y - this.k.y, near[0].x - this.k.x);
    for (const b of near) {
      // Unseen counts double.
      const by = (1 + Math.floor((level(this.k.xp.spoon) - 1) / 3)) * (b.sees > 0 ? 1 : 2);
      if (b.sees <= 0) this.learn('sneaking', 2);
      b.hp -= by; b.hurt = 0.5; b.asleep = 0; b.sees = 2;
      this.slide(b, this.heading, 22);
      this.learn('spoon', 1);
      if (b.hp > 0) continue;
      b.gone = true;
      down.push(b);
      if (b.warden) { this.k.warden = true; this.say('The warden sits down, and is only stones. The chest is yours'); }
    }
    return down;
  }
  /** The old word. Everything near enough goes to sleep. */
  hush(): boolean {
    if (!this.k.word || this.hushIn > 0) return false;
    this.hushIn = Math.max(7, 16 - level(this.k.xp.voice));
    this.ring = 0.9;
    const heard = this.beasts.filter((b) => far(b, this.k) < 270);
    for (const b of heard) b.asleep = b.warden ? 3 + level(this.k.xp.voice) * 0.4 : 6 + level(this.k.xp.voice);
    if (heard.length) this.learn('voice', heard.length + 1);
    return true;
  }

  // ---- Jobs -----------------------------------------------------------------------
  progress(q: Quest): { got: number; done: boolean } {
    const at = this.k.quests[q.id];
    const fresh = !at || at.key !== q.key ? { key: q.key, got: 0, done: false } : at;
    this.k.quests[q.id] = fresh;
    return { got: Math.min(q.needs, q.id === 'friend' ? this.k.berries : q.id === 'pages' ? this.k.pages : fresh.got), done: fresh.done };
  }
  seenOff(q: Quest | undefined, n: number): void { if (q) { this.progress(q); this.k.quests.dark!.got += n; } }
  finish(q: Quest): boolean {
    const p = this.progress(q);
    if (p.done || p.got < q.needs) return false;
    if (q.id === 'friend') this.k.berries -= q.needs;
    if (q.id === 'pages') this.k.pages -= q.needs;
    this.k.quests[q.id]!.done = true;
    this.k.coins += q.coins;
    this.say(`${q.title}: done. ${q.coins} acorn coins for you`);
    return true;
  }

  // ---- Picking things up ------------------------------------------------------------
  /** Everything grows back by the next town day. */
  ripe(what: 'berry' | 'moss' | 'page', i: number, day: number): boolean { return this.k.picked[`${what}${i}`] !== day; }
  pick(what: 'berry' | 'moss' | 'page', i: number, day: number): void {
    if (!this.ripe(what, i, day)) return;
    this.k.picked[`${what}${i}`] = day;
    const n = this.k.kind === 'mole' && what !== 'page' ? 2 : 1;
    if (what === 'berry') this.k.berries += n; else if (what === 'moss') this.k.moss += n; else this.k.pages++;
    this.say(what === 'berry' ? `Pine berries. You have ${this.k.berries}` : what === 'moss' ? `Glow moss. You have ${this.k.moss}` : 'A loose page, only a bit damp');
  }
  light(i: number): void {
    if (this.k.braziers[i]) return;
    this.k.braziers[i] = true;
    const left = this.k.braziers.filter((b) => !b).length;
    this.say(left ? `The fire bowl catches. ${left} more to light` : 'Far off, a stone gate grinds open');
  }
  carry(kind: FindKind): boolean {
    if (this.k.bag.includes(kind)) return false;
    this.k.bag.push(kind);
    return true;
  }
  cook(): boolean {
    if (this.k.berries < 2) return false;
    this.k.berries -= 2; this.k.stew++;
    this.learn('cooking', 3);
    this.say('Berry stew. It smells better than it looks');
    return true;
  }
  eat(): boolean {
    if (!this.k.stew || this.k.hearts >= this.most) return false;
    this.k.stew--;
    this.k.hearts = Math.min(this.most, this.k.hearts + 3);
    return true;
  }
  lantern(): boolean {
    if (this.k.moss < 3 || this.k.bag.includes('lantern')) return false;
    this.k.moss -= 3;
    this.carry('lantern');
    this.learn('cooking', 2);
    this.say('A green lantern. It doesn’t blow out');
    return true;
  }
}
/** For checking that every place in the woods can be got to. */
export const PLACES_OUT: readonly Pt[] = [...BERRIES, ...MOSS, ...PAGES, ...BRAZIERS.map((b) => ({ x: b.x, y: b.y + 34 })), { x: CHEST.x, y: CHEST.y + 40 }, { x: 2380, y: 920 }];
export { LAND, TREES };
