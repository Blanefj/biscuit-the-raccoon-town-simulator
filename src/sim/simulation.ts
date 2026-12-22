import { CONFIG } from '../config';
import { activity, type Activity, type Outcome } from './activities';
import { HOURS_PER_SECOND, STEP } from './clock';
import { writeDiary } from './diary';
import { decide, DRAIN, explain, feel, isOpen, optionLabel, TASTE } from './mind';
import { findPath, walkable } from './path';
import { GAITS, MOOD_PACE, type Pose } from './poses';
import { Rng } from './rng';
import { DOORS, DRY, SPOTS, WOODS, type SpotId } from './spots';
import { NEEDS, type Doing, type LifeEvent, type Needs, type Neighbour, type SimState } from './state';
import type { Pt } from './town';
import { slotAt, villager, VILLAGERS, type VillagerId } from './villagers';
import { nextWeather } from './weather';

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const away = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const TICK_HOURS = STEP * HOURS_PER_SECOND;
const DIARY_PAGES = 120;
const THINK_EVERY = CONFIG.time.ticksPerSecond;

export class Simulation {
  readonly state: SimState;
  private rng: Rng;
  private ticks = 0;
  /** Seconds covered by the current step. */
  private dt = STEP;
  /** Called whenever he finishes something. */
  onEvent: ((e: LifeEvent) => void) | null = null;

  constructor(saved?: SimState, seed: number = CONFIG.seed) {
    // Saves from before a field existed pick up its default.
    this.state = saved ? { ...fresh(seed), ...structuredClone(saved) } : fresh(seed);
    this.rng = new Rng(this.state.rng);
    // Tick-aligned work must land on the same ticks after a reload.
    this.ticks = Math.round((this.state.hours - CONFIG.time.startHour) / TICK_HOURS);
  }

  save(): SimState {
    this.state.rng = this.rng.state;
    return structuredClone(this.state);
  }

  /** Whether a fused step of this many ticks would still land on every whole second. */
  aligned(ticks: number): boolean { return this.ticks % ticks === 0; }

  /** Advance one fixed step, or several fused into one while nobody is watching. */
  step(ticks = 1): void {
    const s = this.state;
    this.ticks += ticks;
    this.dt = STEP * ticks;
    s.hours += TICK_HOURS * ticks;
    for (const n of s.neighbours) this.moveNeighbour(n);
    this.drain();
    if (this.ticks % THINK_EVERY === 0) {
      if (s.hours >= s.weather.until) s.weather = nextWeather(s.weather.kind, s.hours, this.rng);
      s.sky[s.weather.kind] += HOURS_PER_SECOND;
      s.body.mood = feel(s);
      this.notice();
    }
    if (s.aside) this.runAside();
    else this.act();
  }

  // ---- Body ------------------------------------------------------------------
  private drain(): void {
    const s = this.state;
    const DT_HOURS = this.dt * HOURS_PER_SECOND;
    const asleep = s.body.pose === 'sleep';
    for (const n of NEEDS) s.needs[n] -= DRAIN[n] * DT_HOURS * (asleep ? 0.2 : 1);
    if (s.weather.kind === 'rain' && !this.dry) s.needs.comfort -= 0.45 * DT_HOURS;
    for (const n of NEEDS) s.needs[n] = clamp(s.needs[n]);
    s.spirits *= 1 - 0.75 * DT_HOURS;
  }
  /** Indoors, or tucked under something. */
  private get dry(): boolean {
    const { doing, body } = this.state;
    return body.inside !== null || (doing?.id === 'shelter' && doing.stage !== 'walk');
  }
  private give(gain: Partial<Needs>, share = 1): void {
    for (const n of NEEDS) this.state.needs[n] = clamp(this.state.needs[n] + (gain[n] ?? 0) * share);
  }
  private think(lines: readonly string[]): void {
    const { thought } = this.state;
    const others = lines.length > 1 ? lines.filter((l) => l !== thought.text) : lines;
    this.state.thought = { text: others[Math.floor(this.rng.next() * others.length)]!, n: thought.n + 1 };
  }

  // ---- Choosing ------------------------------------------------------------------
  private choose(): void {
    const s = this.state;
    const { pick, tempted } = decide(s, this.rng);
    this.begin(pick.act, pick.who, explain(s, pick), tempted.map(optionLabel));
  }
  private begin(act: Activity, who: VillagerId | null, reason: string, tempted: string[] = []): void {
    const s = this.state;
    const left = act.reflex ? 0.8 : this.rng.range(2.4, 3.8);
    s.doing = { id: act.id, who, stage: 'decide', step: 0, left, total: left, spot: null, reason, tempted, outcome: 0, chased: 0 };
    s.route = [];
    s.butterfly = null;
    s.body.pose = act.reflex ? 'peer' : 'idle';
    this.think(who ? [`I wonder what ${villager(who).name} is up to.`, ...act.idea] : act.idea);
  }

  /** Once a second: does anything justify dropping what he's doing? */
  private notice(): void {
    const s = this.state;
    const d = s.doing;
    if (!d) return;
    const act = activity(d.id);
    if (s.body.pose === 'sleep' || d.stage === 'react') return;
    if (s.weather.kind === 'rain' && !act.rainproof && !this.dry) {
      s.lastDone[d.id] = s.hours - 2;
      return this.begin(activity('shelter'), null, `It started raining while he was ${d.who ? 'out visiting' : 'out'}, and he hates a wet tail.`);
    }
    // One emergency never interrupts another: exhausted and starving, he would dither between them forever.
    const resting = ['sleep', 'nap', 'doze'].includes(d.id);
    if (s.needs.energy < 0.045 && !resting && !act.gain.hunger) return this.begin(activity('doze'), null, 'He was so tired that he nodded off on the spot.');
    // Hunger only breaks in when it is truly bad, and never into a meal or on the way to one.
    if (s.needs.hunger < 0.04 && !resting && !act.gain.hunger && d.stage !== 'decide') { s.lastDone[d.id] = s.hours; return this.choose(); }
    if (d.stage === 'walk' && act.shop && d.step === 0 && !isOpen(act.shop, s.hours % 24)) {
      s.spirits = clamp(s.spirits - 0.15, -1);
      s.lastDone[d.id] = s.hours;
      this.choose();
      this.think(['Closed?! Hmph.']);
      return;
    }
    this.whim(d);
  }

  /** Small unplanned moments on the way to somewhere else. */
  private whim(d: Doing): void {
    const s = this.state;
    if (d.stage !== 'walk' || s.aside || s.butterfly || s.body.inside || s.weather.kind === 'rain') return;
    for (const n of s.neighbours) {
      if (n.home || n.id === d.who || away(n, s.body) > 95 || s.hours - (s.lastGreeted[n.id] ?? -99) < 4) continue;
      s.lastGreeted[n.id] = s.hours;
      if (s.body.mood === 'grumpy') return;
      const name = villager(n.id).name;
      s.body.heading = Math.atan2(n.y - s.body.y, n.x - s.body.x);
      s.aside = { pose: 'wave', left: 2.4 };
      s.friends[n.id] = clamp(s.friends[n.id] + 0.01);
      this.give({ social: 0.04 });
      this.think([`Hi, ${name}!`, `${name}! Hello! It’s me!`]);
      return;
    }
    if (s.hours < s.nextWhim || s.needs.hunger < 0.2) return;
    const hour = s.hours % 24;
    if (hour > 7 && hour < 19 && this.rng.next() < 0.07) {
      s.nextWhim = s.hours + this.rng.range(1.2, 3.2);
      const dash = s.weather.kind === 'sun' && s.needs.energy > 0.4 && this.rng.next() < 0.4 ? this.dashPoint() : null;
      if (dash) {
        s.butterfly = dash;
        s.route.unshift(dash, { x: s.body.x, y: s.body.y });
        this.think(['Butterfly! Back in a second!']);
      } else {
        s.aside = { pose: 'sniff', left: this.rng.range(3, 4.5) };
        this.think(['Ooh. Flower.', 'Wait. Smell first.']);
      }
      this.give({ fun: 0.06, curiosity: 0.04 });
    }
  }
  private dashPoint(): Pt | null {
    const { body } = this.state;
    for (let i = 0; i < 12; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const r = this.rng.range(70, 130);
      const p = { x: body.x + Math.cos(a) * r, y: body.y + Math.sin(a) * r };
      let clear = true;
      for (let k = 0.05; k <= 1; k += 0.05) clear &&= walkable({ x: body.x + (p.x - body.x) * k, y: body.y + (p.y - body.y) * k });
      if (clear) return p;
    }
    return null;
  }
  private runAside(): void {
    const { aside, body } = this.state;
    if (!aside) return;
    body.pose = aside.pose;
    aside.left -= this.dt;
    if (aside.left <= 0) this.state.aside = null;
  }

  // ---- Doing ----------------------------------------------------------------------
  private act(): void {
    const s = this.state;
    if (!s.doing) {
      this.choose();
      s.doing!.left -= this.dt;
      return;
    }
    const d = s.doing;
    if (d.stage === 'walk') return this.walk(d);
    d.left -= this.dt;
    const act = activity(d.id);
    if (d.stage === 'perform') {
      this.give(act.gain, this.dt / act.steps.reduce((sum, st) => sum + (st.secs[0] + st.secs[1]) / 2, 0));
      if (this.ticks % (THINK_EVERY * 11) === 0) this.think(act.steps[d.step]!.think);
      if (s.body.pose === 'sleep' && d.id === 'sleep' && this.rested()) d.left = 0;
      if (d.id === 'shelter' && s.weather.kind !== 'rain') d.left = 0;
    }
    if (d.left > 0) return;
    // Time overshot in this stage counts toward the next, so fused steps keep the same pace.
    const spill = d.left;
    if (d.stage === 'decide') this.setOff(d, act);
    else if (d.stage === 'arrive') this.perform(d, act);
    else if (d.stage === 'perform') {
      if (d.step + 1 < act.steps.length) { d.step++; this.setOff(d, act); } else this.react(d, act);
    } else this.finish(d, act);
    if ((d as Doing).stage === 'walk') d.left = spill;
    else d.left += spill;
  }
  private rested(): boolean {
    const hour = this.state.hours % 24;
    return this.state.needs.hunger < 0.03 || (this.state.needs.energy > 0.97 && hour > 5.5 && hour < 20);
  }

  private setOff(d: Doing, act: Activity): void {
    const s = this.state;
    const step = act.steps[d.step]!;
    const b = s.body;
    s.butterfly = null;
    let to: Pt;
    d.spot = null;
    if (step.at === 'who') {
      const n = s.neighbours.find((x) => x.id === d.who)!;
      const side = b.x < n.x ? -1 : 1;
      to = [side, -side].map((k) => ({ x: n.x + k * 50, y: n.y + 5 })).find(walkable) ?? { x: n.x, y: n.y + 34 };
    } else if (step.at === 'near') {
      to = this.dashPoint() ?? b;
      if (step.run) s.butterfly = { x: to.x, y: to.y };
    } else if (step.at === 'here') {
      if (d.id !== 'shelter') return this.arrive(d, 0.2);
      d.spot = this.nearestDry();
      to = SPOTS[d.spot];
    } else {
      d.spot = step.at === 'woods' ? WOODS[Math.floor(this.rng.next() * WOODS.length)]! : step.at;
      to = SPOTS[d.spot];
    }
    this.routeTo(to, d.spot);
    d.stage = 'walk';
  }
  private nearestDry(): SpotId {
    const { body, hours } = this.state;
    const usable = DRY.filter((id) => id !== 'cafeTable' && id !== 'armchair' || isOpen(SPOTS[id].place ?? 'house', hours % 24));
    return usable.reduce((a, b) => (away(SPOTS[b], body) < away(SPOTS[a], body) ? b : a));
  }

  private routeTo(to: Pt, spot: SpotId | null): void {
    const s = this.state;
    const b = s.body;
    const stand = spot ? SPOTS[spot] : null;
    const into = stand && 'in' in stand ? stand.in : null;
    if (into && b.inside === into) { s.route = [{ x: to.x, y: to.y }]; return; }
    const from = b.inside ? DOORS[b.inside] : b;
    const goal = into ? DOORS[into] : to;
    s.route = b.inside ? [{ ...from, inside: null }] : [];
    s.route.push(...findPath(from, goal));
    if (into) s.route.push({ ...goal, inside: into }, { x: to.x, y: to.y });
  }

  private walk(d: Doing): void {
    const s = this.state;
    const b = s.body;
    const running = s.butterfly !== null;
    const gait: Pose = running ? 'run' : s.weather.kind === 'rain' && !b.inside ? 'scurry' : 'walk';
    b.pose = gait;
    const pace = CONFIG.animal.walkSpeed * MOOD_PACE[b.mood] * (gait === 'run' ? 2 : gait === 'scurry' ? 1.45 : 1);
    let budget = pace * (this.dt - Math.min(0, d.left));
    d.left = 0;
    while (budget > 0 && s.route.length > 0) {
      const next = s.route[0]!;
      const dist = away(next, b);
      const move = Math.min(dist, budget);
      if (dist > 0.01) {
        b.heading = Math.atan2(next.y - b.y, next.x - b.x);
        b.x += ((next.x - b.x) / dist) * move;
        b.y += ((next.y - b.y) / dist) * move;
        b.travelled += move;
      }
      budget -= move;
      if (move >= dist) {
        s.route.shift();
        if (next.inside !== undefined) b.inside = next.inside;
        if (s.butterfly && next.x === s.butterfly.x && next.y === s.butterfly.y) s.butterfly = null;
      }
    }
    if (s.route.length > 0) return;

    if (d.who) {
      const n = s.neighbours.find((x) => x.id === d.who)!;
      const gone = n.home || d.chased >= 3;
      if (away(n, b) > 75 || n.home) {
        if (gone) {
          s.lastDone[`chat:${d.who}`] = s.hours - 3;
          const name = villager(d.who).name;
          this.choose();
          this.think([`Aw. Missed ${name}.`]);
          return;
        }
        d.chased++;
        return this.setOff(d, activity(d.id));
      }
    }
    this.arrive(d, 1.1);
    d.left -= budget / pace;
  }
  private arrive(d: Doing, pause: number): void {
    const b = this.state.body;
    d.stage = 'arrive';
    d.left = d.total = pause;
    if (d.spot) b.heading = SPOTS[d.spot].face;
    if (d.who) {
      const n = this.state.neighbours.find((x) => x.id === d.who)!;
      b.heading = Math.atan2(n.y - b.y, n.x - b.x);
      n.heading = b.heading + Math.PI;
      n.talking = 40;
    }
    b.pose = 'idle';
  }
  private perform(d: Doing, act: Activity): void {
    const step = act.steps[d.step]!;
    d.stage = 'perform';
    d.left = d.total = this.rng.range(...step.secs);
    this.state.body.pose = d.spot === 'oakShelter' ? 'shelter' : step.pose;
    if (d.who) {
      const v = villager(d.who);
      this.think([...step.think, `${v.name} knows a lot about ${v.topics[Math.floor(this.rng.next() * v.topics.length)]!}.`]);
    } else this.think(step.think);
    if (d.id === 'sleep' && d.step === 0) this.writeUp();
  }
  /** Last thing before lights out. */
  private writeUp(): void {
    const s = this.state;
    s.rng = this.rng.state;
    const entry = writeDiary(s);
    if (!entry) return;
    s.diary.push(entry);
    if (s.diary.length > DIARY_PAGES) s.diary.shift();
    s.today = [];
    s.sky = { sun: 0, cloud: 0, rain: 0, fog: 0 };
  }
  private react(d: Doing, act: Activity): void {
    const s = this.state;
    let roll = this.rng.next() * act.outcomes.reduce((sum, o) => sum + o.weight, 0);
    d.outcome = Math.max(0, act.outcomes.findIndex((o) => (roll -= o.weight) <= 0));
    const o: Outcome = act.outcomes[d.outcome]!;
    d.stage = 'react';
    d.left = d.total = this.rng.range(3.2, 4.4);
    s.body.pose = GAITS.includes(o.pose) ? 'shelter' : o.pose;
    if (s.body.pose === 'cheer' || s.body.pose === 'wave') s.body.heading = d.who ? s.body.heading : Math.PI / 2;
    this.think(o.think);
    this.give(o.gain ?? {});
    s.spirits = clamp(s.spirits + o.joy, -1);
    this.remember(d, act, o);
  }

  private remember(d: Doing, act: Activity, o: Outcome): void {
    const s = this.state;
    s.lastDone[d.who ? `chat:${d.who}` : act.id] = s.hours;
    s.timesDone[act.id] = (s.timesDone[act.id] ?? 0) + 1;
    const spot = act.steps.map((st) => st.at).find((at) => at in SPOTS) as SpotId | undefined;
    const where = spot ? SPOTS[spot].place : null;
    // Affection drifts toward how a place has actually treated him.
    if (where) s.placeLove[where] = clamp((s.placeLove[where] ?? 0) * 0.975 + o.joy * 0.09, -0.6);
    const ate = act.food && (act.id !== 'fish' || o.gain?.hunger) ? act.food : null;
    if (ate) s.foodLove[ate] = (s.foodLove[ate] ?? 0) + (TASTE[ate] - (s.foodLove[ate] ?? 0)) * 0.14;
    const first = s.timesDone[act.id] === 1;
    const outcomeKey = `${act.id}:${d.outcome}`;
    s.tally[outcomeKey] = (s.tally[outcomeKey] ?? 0) + 1;
    let extra: LifeEvent['extra'] = null;
    let text = o.note;
    let value = o.joy;
    if (d.who) {
      const v = villager(d.who);
      const before = s.friends[d.who];
      s.friends[d.who] = clamp(before + 0.055 * (1 - before));
      if (before < 0.02) { extra = 'met'; text = `He met ${v.name}, the ${v.job}, properly for the first time.`; }
      else if (before < 0.35 && s.friends[d.who] >= 0.35) { text = `He and ${v.name} became friends.`; value = 0.5; extra = 'friends'; }
      else if (before > 0.35 && this.rng.next() < 0.22) {
        extra = 'gift';
        text = `${v.name} saved him a treat.`;
        value = 0.5;
        this.give({ hunger: 0.18 });
        this.think([`${v.name} saved this for ME?`]);
      }
    }
    const share = o.weight / act.outcomes.reduce((sum, x) => sum + x.weight, 0);
    const event: LifeEvent = {
      hours: s.hours, id: act.id, outcome: d.outcome, who: d.who, extra, joy: value, note: text ?? null, first,
      n: s.tally[outcomeKey], rarity: 1 - share * (act.rare ?? 1),
    };
    if (act.id !== 'sleep') s.today.push(event);
    this.onEvent?.(event);
    if (text) {
      s.memories.push({ hours: s.hours, act: act.id, text, value });
      if (s.memories.length > 120) s.memories.shift();
    }
  }
  private finish(d: Doing, _act: Activity): void {
    if (d.who) this.state.neighbours.find((n) => n.id === d.who)!.talking = 0;
    this.state.doing = null;
  }

  // ---- Everyone else -----------------------------------------------------------------
  private moveNeighbour(n: Neighbour): void {
    const s = this.state;
    if (n.talking > 0) {
      n.talking -= this.dt;
      if (s.doing?.who !== n.id) n.talking = 0;
      return;
    }
    const v = villager(n.id);
    if (this.ticks % THINK_EVERY === 0) {
      // Sensible creatures go home when it rains.
      const home = v.day[v.day.length - 1]!;
      const slot = s.weather.kind === 'rain' ? home : slotAt(v, s.hours % 24);
      const index = v.day.indexOf(slot);
      if (index !== n.slot) {
        n.slot = index;
        n.home = false;
        n.route = findPath(n, slot[1]);
        n.walking = true;
      }
    }
    if (!n.walking) return;
    let budget = (s.weather.kind === 'rain' ? 85 : 46) * this.dt;
    while (budget > 0 && n.route.length > 0) {
      const next = n.route[0]!;
      const dist = away(next, n);
      const move = Math.min(dist, budget);
      if (dist > 0.01) {
        n.heading = Math.atan2(next.y - n.y, next.x - n.x);
        n.x += ((next.x - n.x) / dist) * move;
        n.y += ((next.y - n.y) / dist) * move;
        n.travelled += move;
      }
      budget -= move;
      if (move >= dist) n.route.shift();
    }
    if (n.route.length === 0) {
      const slot = v.day[n.slot]!;
      n.walking = false;
      n.heading = slot[1].face;
      n.home = slot[2] ?? false;
    }
  }
}

function fresh(seed: number): SimState {
  const hours = CONFIG.time.startHour;
  return {
    version: 1, hours, rng: seed, weather: { kind: 'sun', until: hours + 6 },
    body: { x: 500, y: 560, heading: Math.PI / 2, pose: 'idle', mood: 'content', travelled: 0, inside: null },
    needs: { hunger: 0.5, energy: 0.92, fun: 0.6, social: 0.6, comfort: 0.8, curiosity: 0.55 },
    spirits: 0.1, doing: null, aside: null, route: [], thought: { text: 'Good morning, Mossbell.', n: 0 }, butterfly: null, nextWhim: hours + 0.3,
    lastDone: {}, timesDone: {}, placeLove: { bakery: 0.12 }, foodLove: {},
    friends: { marnie: 0, otto: 0, wren: 0, fergus: 0 }, lastGreeted: {}, memories: [], today: [], sky: { sun: 0, cloud: 0, rain: 0, fog: 0 }, tally: {}, diary: [], diaryUsed: {},
    neighbours: VILLAGERS.map((v) => {
      const slot = slotAt(v, hours);
      return { id: v.id, x: slot[1].x, y: slot[1].y, heading: slot[1].face, travelled: 0, walking: false, home: slot[2] ?? false, slot: v.day.indexOf(slot), talking: 0, route: [] };
    }),
  };
}
