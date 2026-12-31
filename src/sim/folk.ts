/** The neighbours, living by the same brain as Biscuit. Each sees the town as if they were the one it is about. */
import { activity } from './activities';
import { creation, newGrowth, tempts, visited } from './growth';
import { decide, drainOf, feel, lostOption, weigh, type Temperament } from './mind';
import { Rng } from './rng';
import type { Thing } from './path';
import type { Simulation } from './simulation';
import type { Doing, LifeEvent, Mind, Needs, Neighbour, SimState } from './state';
import { WELL, type Pt } from './town';
import { entranced, RING } from './calling';
import { atan2 } from './exact';
import { GOES, keyOf, LOOKS_AT, onToday, standFor } from './fair';
import { slotAt, villager, townsfolk, type Villager, type VillagerId } from './villagers';

const NATURE: Record<string, Temperament> = {
  marnie: { curious: 0.5, lazy: 0.2, social: 0.85, foodie: 0.8, tidy: 0.8 },
  otto: { curious: 0.9, lazy: 0.5, social: 0.3, foodie: 0.5, tidy: 0.7 },
  wren: { curious: 0.6, lazy: 0.15, social: 0.55, foodie: 0.45, tidy: 0.6 },
  fergus: { curious: 0.4, lazy: 0.9, social: 0.7, foodie: 0.6, tidy: 0.35 },
  tam: { curious: 0.7, lazy: 0.35, social: 0.75, foodie: 0.55, tidy: 0.3 },
};
/** Inventing, building and programming still belong to Biscuit alone. */
const NOT_YET: ReadonlySet<string> = new Set(['gather', 'plan', 'build', 'study', 'code', 'ponder', 'own', 'use', 'mend', 'scheme', 'aim', 'tinker', 'dairy', 'taste', 'kite', 'fly', 'wheel', 'pastry', 'stitch', 'hang', 'mail', 'guide', 'tryroots', 'rootnap', 'pot', 'tend', 'riddle', 'guesses', 'mendbot', 'teachbot', 'windbot', 'watchbot', 'patbot', 'jar', 'feed', 'knead', 'loaf', 'snowman', 'bugs', 'comb', 'fossick', 'donate', 'furnish', 'arrange', 'campfire']);
/** Ticks between turns when standing still. Divides a second exactly. */
const STRIDE = 10;
const AT_HOME: ReadonlySet<string> = new Set(['bed', 'pantry', 'homeWindow']);

/** Their front door is wherever their timetable used to leave them at night. */
const homeOf = (v: Villager): Pt & { face: number } => v.day[v.day.length - 1]![1];
/** The activities are written about Biscuit. Say who is really meant. */
const about = (name: string, line: string): string => line.replace(/\b[Hh]e’/g, `${name}’`).replace(/\b[Hh]e\b/g, name).replace(/\b[Hh]is\b/g, `${name}’s`).replace(/\bhimself\b/g, 'alone').replace(/\bhim\b/g, name);

function newMind(town: SimState, v: Villager, n: Neighbour): Mind {
  let seed = town.rng;
  for (const c of v.id) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0;
  return {
    rng: seed >>> 0,
    body: { x: n.x, y: n.y, heading: n.heading, pose: 'idle', mood: 'content', travelled: n.travelled, inside: null },
    needs: { hunger: 0.6, energy: 0.9, fun: 0.6, social: 0.6, comfort: 0.8, curiosity: 0.55 },
    spirits: 0.1, doing: null, aside: null, route: [], thought: { text: 'Morning.', n: 0 }, butterfly: null, nextWhim: town.hours + 0.5,
    lastDone: {}, timesDone: {}, placeLove: {}, foodLove: {}, lastGreeted: {}, memories: [], today: [], tally: {}, growth: newGrowth(town.hours),
    friends: Object.fromEntries(['biscuit', ...townsfolk(town).map((o) => o.id)].filter((id) => id !== v.id).map((id) => [id, id === 'biscuit' ? town.friends[v.id] : 0.2])) as Mind['friends'],
  };
}

/** Biscuit, as the others see him. */
const biscuit = (town: SimState): Neighbour => {
  const b = town.body;
  return { id: 'biscuit' as VillagerId, x: b.x, y: b.y, heading: b.heading, travelled: b.travelled, walking: town.doing?.stage === 'walk', home: b.inside !== null || b.pose === 'sleep', slot: 0, talking: 0, route: [] };
};

/**
 * One neighbour's mind, with the shared parts of the town showing through. Also what the page reads about them.
 * The town's parts are hidden properties, so that saving a mind saves only what is its own.
 */
export function viewOf(town: SimState, id: VillagerId): SimState {
  const mind = town.folk![id]!;
  if (!Object.prototype.hasOwnProperty.call(mind, 'hours')) {
    const shared: Record<string, () => unknown> = {
      version: () => town.version, lost: () => town.lost, calling: () => town.calling, me: () => id, hours: () => town.hours, weather: () => town.weather, snow: () => town.snow, epoch: () => town.epoch, snowDay: () => town.snowDay, sky: () => town.sky, diary: () => [], diaryUsed: () => ({}),
      neighbours: () => [...town.neighbours.filter((n) => n.id !== id), biscuit(town)],
    };
    for (const [key, get] of Object.entries(shared)) Object.defineProperty(mind, key, { get });
  }
  return mind as unknown as SimState;
}

/** Handed the class to build on, so that this file and the simulation don't have to load each other in a circle. */
export function makeFolk(Base: typeof Simulation, town: SimState): { turn(ticks: number, fused: number): void }[] {
  town.folk ??= {};
  for (const v of townsfolk(town)) {
    const mind = (town.folk[v.id] ??= newMind(town, v, town.neighbours.find((n) => n.id === v.id)!));
    // Minds from before a field existed pick up its default.
    const blank = newGrowth(town.hours);
    mind.growth = { ...blank, ...mind.growth, skills: { ...blank.skills, ...mind.growth.skills } };
  }

  class Folk extends Base {
    private me: Villager;
    private look: Neighbour;
    private needRate: Needs;
    constructor(private town: SimState, id: VillagerId) {
      // The base class copies what it is given, so hand it nothing and point it at the live view afterwards.
      super();
      this.me = villager(id);
      this.look = town.neighbours.find((n) => n.id === id)!;
      this.needRate = drainOf(NATURE[id]!);
      Object.defineProperty(this, 'state', { value: viewOf(town, id) });
      this.rng = new Rng(town.folk![id]!.rng);
    }
    protected override get things(): readonly Thing[] { const g = this.town.growth; return g.project ? [...g.creations, g.project] : g.creations; }
    protected override get appetite(): Needs { return this.needRate; }

    turn(ticks: number, fused: number): void {
      const s = this.state;
      if (this.look.down) return;
      // Walking has to look smooth. Everything else is only worked out a few times a second, which saves a lot of work.
      const every = s.doing?.stage === 'walk' || fused > 1 ? fused : STRIDE;
      if (ticks % every !== 0) return;
      this.ticks = ticks;
      this.dt = every / 20;
      this.drain();
      const second = ticks % 20 === 0;
      // Someone has stopped to talk to them.
      if (entranced(this.town, this.me.id)) {
        if (s.doing?.id !== 'sleepwalk') { s.aside = null; this.look.talking = 0; s.body.mood = 'sleepy'; this.begin(activity('sleepwalk'), null, '…'); }
        this.act();
      } else if (this.look.talking > 0 && s.doing?.id !== 'chat') {
        this.look.talking -= this.dt;
        s.body.pose = 'chat';
      } else {
        if (s.doing?.id === 'sleepwalk') this.choose();
        if (second) { s.body.mood = feel(s); this.notice(); }
        if (s.aside) this.runAside(); else this.act();
      }
      this.town.folk![this.me.id]!.rng = this.rng.state;
      this.show();
    }
    /** How they look from outside. */
    private show(): void {
      const { body, doing } = this.state;
      const n = this.look;
      n.x = body.x; n.y = body.y; n.heading = body.heading; n.travelled = body.travelled;
      n.walking = doing?.stage === 'walk';
      const home = homeOf(this.me);
      const indoorsAtHome = !n.walking && body.pose !== 'idle' && Math.abs(body.x - home.x) < 2 && Math.abs(body.y - home.y) < 2 && doing !== null && doing.id !== 'work';
      n.home = indoorsAtHome || (body.inside !== null && body.inside !== this.town.body.inside);
      n.visit = doing?.id === 'visit' && doing.thing ? { thing: doing.thing, until: 1e9 } : null;
    }

    protected override decide(): ReturnType<typeof decide> {
      const s = this.state;
      const me = NATURE[this.me.id]!;
      const hour = s.hours % 24;
      const [from] = this.me.day[0]!;
      const [until] = this.me.day[this.me.day.length - 1]!;
      const extra = [];
      if (hour >= from && hour < until - 3 && s.weather.kind !== 'rain' && s.needs.energy > 0.3) {
        const work = weigh(s, activity('work'), null, null, me);
        extra.push({ ...work, score: work.score * 2.4 + 0.25, why: ['there’s work to be done', ...work.why] });
      }
      const gone = lostOption(s, this.me.id, me);
      if (gone) extra.push(gone);
      const never = this.me.id === 'wren' ? new Set([...NOT_YET, 'carrot']) : NOT_YET;
      return decide(s, this.rng, me, never, extra);
    }
    protected override choose(): void {
      const c = this.state.weather.kind !== 'rain' && this.rng.next() < 0.06 ? tempts(this.town, this.me.id, this.state.body, this.rng) : null;
      if (c) this.begin(activity('visit'), null, `He wanted to try ${c.design.name}.`, [], c.id);
      else super.choose();
    }
    protected override begin(...args: Parameters<Simulation['begin']>): void {
      args[2] = about(this.me.name, args[2]);
      super.begin(...args);
    }
    protected override setOff(d: Doing, act: ReturnType<typeof activity>): void {
      const s = this.state;
      const at = act.steps[d.step]!.at;
      const made = d.id === 'visit' ? creation(this.town, d.thing) : null;
      if (d.id === 'visit' && !made) return this.choose();
      const to = made ? { x: made.x + 24, y: made.y + 6 }
        : d.id === 'work' ? slotAt(this.me, s.hours % 24)[1]
        : standFor(this.me.id, d.id) ? standFor(this.me.id, d.id)!
        : d.id === 'sleepwalk' ? RING[this.me.id]
        : AT_HOME.has(at) || d.id === 'shelter' ? homeOf(this.me)
        : null;
      if (!to) return super.setOff(d, act);
      s.butterfly = null;
      d.spot = null;
      this.routeTo(to, null);
      d.stage = 'walk';
    }
    protected override arrive(d: Doing, pause: number): void {
      super.arrive(d, pause);
      const s = this.state;
      if (d.id === 'sleepwalk') s.body.heading = atan2(WELL.y - s.body.y, WELL.x - s.body.x);
      if (d.id === 'work') s.body.heading = slotAt(this.me, s.hours % 24)[1].face;
      if (GOES[d.id]) { s.growth.fair.went = keyOf(s, onToday(s) ?? { kind: GOES[d.id]!, from: 0, to: 0 }); const p = LOOKS_AT[d.id]!; s.body.heading = atan2(p.y - s.body.y, p.x - s.body.x); }
      const made = d.id === 'visit' ? creation(this.town, d.thing) : null;
      if (made) visited(this.town, this.me.id, this.me.name, made, () => {});
    }
    protected override record(e: Omit<LifeEvent, 'hours'>): void {
      const s = this.state;
      if (!e.note) return;
      s.memories.push({ hours: s.hours, act: e.id, text: about(this.me.name, e.note), value: e.joy });
      if (s.memories.length > 60) s.memories.shift();
    }
    protected override writeUp(): void {}
    protected override lookAbout(): void {}
    protected override followUp(): void {}
    protected override live(): void {}
  }
  return townsfolk(town).map((v) => new Folk(town, v.id));
}
