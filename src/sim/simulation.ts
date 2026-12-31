import { atan2, cos, exp, hypot, sin } from './exact';
import { plain } from './crafts';
import { CONFIG } from '../config';
import { activity, type Activity, type Outcome } from './activities';
import { HOURS_PER_SECOND, STEP } from './clock';
import { writeDiary } from './diary';
import { checkDesign, sittable } from './crafts';
import { actOf, ask, creation, curiousAbout, discovered, hourly, learn, newGrowth, odds, roofs, take, type Creation, type Fact, type Growth, type Mark, type Project, type Want } from './growth';
import { checkWord, hear, onHisMind } from './heard';
import { learned, now as soNow, tinker, toss, wellbeing } from './rules';
import { carryOn, checkScheme, dreams, hatch, lookAbout, mutter, noted, puzzled, testDue } from './aims';
import { buggy, checkProgram } from './code';
import { nextLine, sense, sitBy, stageOf, tellHim } from './loss';
import { openBook, readIt, shutBook } from './books';
import { begin as sitDown, partWays, sayIt, speak } from './talks';
import { confide, dwell, front, tellStory } from './story';
import { pulse, riftWith, stir, talked, warm } from './heart';
import { share, start, taste } from './dairy';
import { potUp, spotDish, tend } from './bonsai';
import { chalkUp, lookAt, passBy, spotSlate } from './riddles';
import { seasonOf } from './calendar';
import { firstFlakes, noticeYear, rollSnowman, settleSnow } from './seasons';
import { celebrate, enter, GOES, listen, mind as mindFair, trade, went } from './fair';
import { arrange, furnish, present } from './home';
import { byTheFire, stepCamp, WHO } from './newcomer';
import { canHunt, decideOn, handOver, HUNTS, look, openRoom, putAway, sitOver } from './museum';
import { bakeLoaf, breakBread, feed, fetchJar, knead, spotJar } from './sourdough';
import { deliver, foldPost, meet, openPost, spotPost } from './friend';
import { outOnIt, lieOut, seeRoots, sleptOut, speakOfRoots, spotRoot, tieOn, tryRoots } from './roots';
import { hang, sew, speakOfHat, spotPeg, stepHat } from './hat';
import { bake, handRound, makeWheel, spotTable } from './pastry';
import { flyKite, leaveKite, makeKite, spotPapers } from './kite';
import { letGo, rewordWish } from './wishes';
import { below, goesDown, newBelow } from './well';
import { wantsBed, attempt, emptyRiver, entranced, letSlip, newCalling, onEdge, rouses, stir as stirWell, watched, type Ways } from './calling';
import { tellNote } from './notes';
import { nightly } from './nights';
import { murky, rewordDream } from './murk';
import { settle as settleQuestion, strike, turned, turnPages } from './notebook';
import { pose, settleOn } from './will';
import { keep, readyToKeep, recall } from './keeps';
import { lostOption, decide, DRAIN, explain, feel, openNow, optionLabel, TASTE, foodAbout, wellOption, bedOption } from './mind';
import { checkNotion, pastime } from './pastimes';
import { makeFolk } from './folk';
import { findPath, taken, walkable, type Thing } from './path';
import { GAITS, MOOD_PACE, type Pose } from './poses';
import { Rng } from './rng';
import { botAt, BOT_ACTS, mendBot, patBot, runBot, settleBot, sitWithBot, speakOfBot, spotRobot, taughtBot, watchedBot, windBot } from './robot';
import { believe, checkNotice, muse, sleepOnIt, WEIGHT } from './self';
import { DOORS, DRY, SPOTS, WOODS, type SpotId } from './spots';
import { NEEDS, type Doing, type LifeEvent, type Needs, type SimState } from './state';
import type { Pt } from './town';
import { slotAt, villager, VILLAGERS, type VillagerId } from './villagers';
import { nextWeather } from './weather';

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const away = (a: Pt, b: Pt): number => hypot(a.x - b.x, a.y - b.y);
const TICK_HOURS = STEP * HOURS_PER_SECOND;
const DIARY_PAGES = 120;
const THINK_EVERY = CONFIG.time.ticksPerSecond;

export class Simulation {
  readonly state: SimState;
  protected rng: Rng;
  private folk: { turn(ticks: number, fused: number): void }[] | null = null;
  protected ticks = 0;
  /** Seconds covered by the current step. */
  protected dt = STEP;
  private readonly mark: Mark = (id, what, note, joy) => this.record({ id, what, note, joy, outcome: 0, who: null, extra: null, first: false, n: 1, rarity: 0.9 });
  private readonly ways: Ways = { mark: this.mark, think: (line) => this.think([line]) };
  /** Called whenever he finishes something. */
  onEvent: ((e: LifeEvent) => void) | null = null;

  constructor(saved?: SimState, seed: number = CONFIG.seed) {
    // Saves from before a field existed pick up its default.
    this.state = saved ? { ...fresh(seed), ...structuredClone(saved) } : fresh(seed);
    // A life from before he could grow starts with what it has already practised.
    this.state.growth = saved?.growth ? { ...newGrowth(this.state.hours), ...structuredClone(saved.growth), skills: { ...newGrowth(0).skills, ...saved.growth.skills } } : grownFrom(this.state);
    this.state.friends.tam ??= 0;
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
    this.live(ticks);
    this.drain();
    if (this.ticks % THINK_EVERY === 0) {
      if (s.hours >= s.weather.until) { const was = s.weather.kind; s.weather = firstFlakes(s) ? { kind: 'snow', until: s.hours + 5 } : nextWeather(was, s.hours, this.rng, seasonOf(s)); turned(s, was); }
      settleSnow(s, HOURS_PER_SECOND);
      s.sky[s.weather.kind] = (s.sky[s.weather.kind] ?? 0) + HOURS_PER_SECOND;
      s.body.mood = feel(s);
      this.notice();
      const seen = below(s, this.mark, (sign) => strike(s, { of: 'well', sign }));
      if (seen) { this.think([seen]); if (!s.aside && s.doing?.stage === 'walk') s.aside = { pose: 'peer', left: 4 }; }
      stirWell(s, this.rng, this.ways);
      const paper = spotPost(s, this.mark) ?? spotRobot(s, this.mark) ?? spotRoot(s, this.mark) ?? spotPapers(s, this.mark) ?? spotPeg(s, this.mark) ?? spotTable(s, this.mark) ?? spotDish(s, this.mark) ?? spotSlate(s, this.mark) ?? spotJar(s, this.mark) ?? noticeYear(s, this.mark) ?? passBy(s, this.rng, this.mark);
      if (paper) { this.think([paper]); if (!s.aside && s.doing?.stage === 'walk') s.aside = { pose: 'peer', left: 4 }; }
      runBot(s, this.mark, (t) => this.think([t]));
      if (stepCamp(s, this.mark, (t) => this.think([t]))) this.folk = null;
      seeRoots(s, this.mark, (t) => this.think([t]));
      stepHat(s, this.rng, this.mark, (t) => this.think([t]));
      mindFair(s, this.rng, this.mark, (t) => this.think([t]));
      const learnt = turnPages(s, this.mark);
      if (learnt) this.think([learnt]);
      const woke = nightly(s, this.mark) ?? murky(s, this.mark);
      if (woke) this.think([woke]);
      sense(s, () => this.rng.next(), { say: (line) => this.think([line]), mark: (text, note, joy) => this.mark('aimed', text, note, joy) });
    }
    if (this.ticks % THINK_EVERY === 0 && this.ticks % (THINK_EVERY * 60) === 0) { hourly(s, this.rng, this.mark); pulse(s, this.rng, this.mark); dwell(s, this.mark); }
    if (s.aside) this.runAside();
    else this.act();
  }

  // ---- Body ------------------------------------------------------------------
  protected get appetite(): Needs { return DRAIN; }
  protected drain(): void {
    const s = this.state;
    const DT_HOURS = this.dt * HOURS_PER_SECOND;
    const asleep = s.body.pose === 'sleep';
    for (const n of NEEDS) s.needs[n] -= this.appetite[n] * DT_HOURS * (asleep || onEdge(s) ? 0.2 : 1);
    if (s.weather.kind === 'rain' && !this.dry) s.needs.comfort -= 0.45 * DT_HOURS;
    if (s.weather.kind === 'snow' && !this.dry) s.needs.comfort -= 0.12 * DT_HOURS;
    for (const n of NEEDS) s.needs[n] = clamp(s.needs[n]);
    s.spirits *= 1 - 0.75 * DT_HOURS;
  }
  /** Indoors, or tucked under something. */
  protected get dry(): boolean {
    const { doing, body } = this.state;
    if (body.inside !== null) return true;
    if (!doing || doing.stage === 'walk' || doing.stage === 'decide') return false;
    return doing.id === 'shelter' || (doing.id === 'use' && !!creation(this.state, doing.thing)?.powers.includes('roof'));
  }
  protected give(gain: Partial<Needs>, share = 1): void {
    for (const n of NEEDS) this.state.needs[n] = clamp(this.state.needs[n] + (gain[n] ?? 0) * share);
  }
  protected think(lines: readonly string[]): void {
    const { thought } = this.state;
    const others = lines.length > 1 ? lines.filter((l) => l !== thought.text) : lines;
    this.state.thought = { text: others[Math.floor(this.rng.next() * others.length)]!, n: thought.n + 1 };
  }

  // ---- Choosing ------------------------------------------------------------------
  protected decide(): ReturnType<typeof decide> {
    const gone = lostOption(this.state, 'biscuit');
    const well = wellOption(this.state);
    return decide(this.state, this.rng, undefined, undefined, [...(gone ? [gone] : []), ...(well ? [well] : []), ...(wantsBed(this.state) ? [bedOption(this.state)] : [])]);
  }
  protected choose(): void {
    const s = this.state;
    toss(s, this.rng);
    const { pick, tempted, options } = this.decide();
    const before = s.growth.want?.id ?? null;
    this.begin(pick.act, pick.who, explain(s, pick), tempted.map(optionLabel), pick.thing ?? null);
    Object.assign(s.doing!, { was: wellbeing(s), so: soNow(s) });
    this.wonder(pick.act.id);
    if (!s.me) pose(s, options, pick, before);
  }
  /** He is still making up his mind, and now he has. */
  offerChoice(id: number, key: string, thought: string, musing: string): boolean {
    const s = this.state;
    const c = settleOn(s, id, key, thought, musing);
    if (!c) return false;
    const { act, who, thing, reason } = c.could;
    if (c.changed) {
      const { choice } = s.growth.will;
      const other = choice!.could[choice!.usual]!.label;
      const { was, so } = s.doing!;
      if (choice!.want !== null && s.growth.want?.id === choice!.want) s.growth.want = null;
      this.begin(actOf(s, act, thing), who, reason, [other], thing);
      Object.assign(s.doing!, { was, so });
      this.wonder(act);
    }
    if (c.thought) this.think([c.thought]);
    return true;
  }
  /** He settles on a question, and on what he thinks the answer is. */
  offerGuess(id: number, key: string, yes: boolean, why: string): boolean { return settleQuestion(this.state, id, key, yes, why, this.mark); }
  private wonder(id: string): void {
    const s = this.state;
    // Looking something up or designing something is when an outside mind may lend a hand.
    const hot = [...s.growth.interests].sort((a, b) => b.heat - a.heat)[0] ?? null;
    const about = id === 'study' ? curiousAbout(s) : hot;
    if (id === 'study' && about) ask(s, { kind: 'research', subject: about.name, question: about.questions[0] ?? null, theme: about.theme });
    if (id === 'ponder') ask(s, { kind: 'pastime', subject: hot?.name ?? null, question: null, theme: hot?.theme ?? null });
    if (id === 'code' && !buggy(s.growth)) ask(s, { kind: 'program', subject: null, question: null, theme: 'making' });
    if (id === 'scheme' && !s.growth.want && !puzzled(s.growth.doings) && !testDue(s)) ask(s, { kind: 'aim', subject: null, question: null, theme: null });
    if (id === 'plan') ask(s, { kind: 'design', subject: about?.name ?? null, question: null, theme: about?.theme ?? null });
  }
  protected begin(act: Activity, who: VillagerId | null, reason: string, tempted: string[] = [], thing: number | null = null): void {
    const s = this.state;
    const left = act.reflex ? 0.8 : this.rng.range(2.4, 3.8);
    s.doing = { id: act.id, who, stage: 'decide', step: 0, left, total: left, spot: null, reason, tempted, outcome: 0, chased: 0, thing };
    s.route = [];
    s.butterfly = null;
    s.body.pose = act.reflex ? 'peer' : 'idle';
    this.think(who && act.id !== 'aim' ? [`I wonder what ${villager(who).name} is up to.`, ...act.idea] : act.idea);
  }

  /** Once a second: does anything justify dropping what he's doing? */
  protected notice(): void {
    const s = this.state;
    const d = s.doing;
    if (!d) return;
    const act = d.id === 'own' ? actOf(s, d.id, d.thing) : activity(d.id);
    if (s.body.pose === 'sleep' || d.stage === 'react') return;
    if (s.weather.kind === 'rain' && (!act.rainproof || (d.id === 'use' && !creation(s, d.thing)?.powers.includes('roof'))) && !this.dry) {
      s.lastDone[d.id] = s.hours - 2;
      return this.begin(activity('shelter'), null, `It started raining while he was ${d.who ? 'out visiting' : 'out'}, and he hates a wet tail.`);
    }
    // One emergency never interrupts another: exhausted and starving, he would dither between them forever.
    const resting = ['sleep', 'nap', 'doze'].includes(d.id);
    if (s.needs.energy < 0.045 && !resting && !act.gain.hunger) return this.begin(activity('doze'), null, 'He was so tired that he nodded off on the spot.');
    // Hunger only breaks in when it is truly bad, and never into a meal or on the way to one.
    if (s.needs.hunger < 0.04 && !resting && !act.gain.hunger && d.stage !== 'decide' && foodAbout(s)) { s.lastDone[d.id] = s.hours; return this.choose(); }
    if (d.stage === 'walk' && act.shop && d.step === 0 && !openNow(s, act.shop)) {
      s.spirits = clamp(s.spirits - 0.15, -1);
      s.lastDone[d.id] = s.hours;
      this.choose();
      this.think(['Closed?! Hmph.']);
      return;
    }
    this.whim(d);
    this.lookAbout();
  }
  /** Whatever lies about, or has gone missing, where he happens to be. */
  protected lookAbout(): void {
    const seen = lookAbout(this.state, this.mark);
    if (!seen) return;
    this.think([seen]);
    if (!this.state.aside && this.state.doing?.stage === 'walk') this.state.aside = { pose: 'peer', left: 3 };
  }

  /** Small unplanned moments on the way to somewhere else. */
  protected whim(d: Doing): void {
    const s = this.state;
    if (d.stage !== 'walk' || s.aside || s.butterfly || s.body.inside || s.weather.kind === 'rain') return;
    for (const n of s.neighbours) {
      if (n.home || entranced(s, n.id) || (n.down && stageOf(s.lost, 'biscuit') >= 3) || n.id === d.who || away(n, s.body) > 95 || s.hours - (s.lastGreeted[n.id] ?? -99) < 4) continue;
      s.lastGreeted[n.id] = s.hours;
      if (s.body.mood === 'grumpy') return;
      const name = villager(n.id).name;
      s.body.heading = atan2(n.y - s.body.y, n.x - s.body.x);
      s.aside = { pose: 'wave', left: 2.4 };
      if (riftWith(s, n.id)) { this.think([`There’s ${name}. Do I wave? I waved. It was a small one.`]); return; }
      warm(s, n.id, 0.01);
      this.give({ social: 0.04 });
      this.think([`Hi, ${name}!`, `${name}! Hello! It’s me!`]);
      return;
    }
    if (s.hours < s.nextWhim || s.needs.hunger < 0.2) return;
    const hour = s.hours % 24;
    if (hour > 7 && hour < 19 && this.rng.next() < 0.07) {
      s.nextWhim = s.hours + this.rng.range(1.2, 3.2);
      const dash = s.weather.kind === 'sun' && seasonOf(s) !== 'winter' && s.needs.energy > 0.4 && this.rng.next() < 0.4 ? this.dashPoint() : null;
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
  /** Everything anyone has built or is building, all of it to be walked round. */
  protected get things(): readonly Thing[] { const g = this.state.growth; return g.project ? [...g.creations, g.project] : g.creations; }
  protected dashPoint(): Pt | null {
    const { body } = this.state;
    const { things } = this;
    for (let i = 0; i < 12; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const r = this.rng.range(70, 130);
      const p = { x: body.x + cos(a) * r, y: body.y + sin(a) * r };
      let clear = true;
      for (let j = 1; j <= 100 && clear; j++) {
        const q = { x: body.x + ((p.x - body.x) * j) / 100, y: body.y + ((p.y - body.y) * j) / 100 };
        clear = walkable(q) && !taken(q, things);
      }
      if (clear) return p;
    }
    return null;
  }
  protected runAside(): void {
    const { aside, body } = this.state;
    if (!aside) return;
    body.pose = aside.pose;
    aside.left -= this.dt;
    if (aside.left > 0) return;
    this.state.aside = null;
    if (this.state.doing?.stage === 'walk') this.state.doing.left += aside.left;
  }

  // ---- Doing ----------------------------------------------------------------------
  protected act(): void {
    const s = this.state;
    if (!s.doing) {
      this.choose();
      s.doing!.left -= this.dt;
      return;
    }
    const d = s.doing;
    if (d.stage === 'walk') return this.walk(d);
    d.left -= this.dt;
    const act = actOf(s, d.id, d.thing);
    if (d.stage === 'perform') {
      if (d.id === 'rootnap' && d.step === 1) lieOut(s, this.dt);
      this.give(act.gain, this.dt / act.steps.reduce((sum, st) => sum + (st.secs[0] + st.secs[1]) / 2, 0));
      const deepIn = speak(s, d.total - d.left, (line) => this.think([line]));
      if (!deepIn && this.ticks % (THINK_EVERY * 11) === 0) {
        const told = this.ticks % (THINK_EVERY * 33) === 0 ? onHisMind(s) : null;
        const awake = s.body.pose !== 'sleep' && d.id !== 'sleep';
        // In quiet moments the big things come back to him, and so does whatever he means to do next.
        const deep = awake && this.ticks % (THINK_EVERY * 77) === 0 ? muse(s) : null;
        const old = awake && !deep && this.ticks % (THINK_EVERY * 143) === 0 ? recall(s) : null;
        const plan = awake && this.ticks % (THINK_EVERY * 55) === 0 ? mutter(s) : null;
        const news = nextLine(s);
        const said = awake && this.ticks % (THINK_EVERY * 99) === 0 ? front(s)[this.ticks % (THINK_EVERY * 198) === 0 ? 1 : 0]?.said.at(-1)?.text : undefined;
        this.think(news ? [news] : said ? [said] : told ? [told.thought] : deep ? [deep] : old ? [old] : plan ? [plan] : awake ? act.steps[d.step]!.think : [...act.steps[d.step]!.think, ...dreams(s)]);
      }
      if (s.body.pose === 'sleep' && d.id === 'sleep' && (this.rested() || rouses(s))) d.left = 0;
      if (d.id === 'shelter' && s.weather.kind !== 'rain') d.left = 0;
    }
    if (d.left > 0) return;
    // Time overshot in this stage counts toward the next, so fused steps keep the same pace.
    const spill = d.left;
    if (d.stage === 'decide') this.setOff(d, act);
    else if (d.stage === 'arrive') this.perform(d, act);
    else if (d.stage === 'perform') {
      if (d.step + 1 < act.steps.length) { d.step++; this.setOff(d, act); } else this.react(d, act);
    } else {
      this.finish(d, act);
      // Straight on to the next thing, or every fused step would waste a moment here.
      if (!s.doing) this.choose();
      s.doing!.left += spill;
      return;
    }
    if ((d as Doing).stage === 'walk') d.left = spill;
    else d.left += spill;
  }
  protected rested(): boolean {
    const hour = this.state.hours % 24;
    return this.state.needs.hunger < 0.03 || (this.state.needs.energy > 0.97 && hour > 5.5 && hour < 20);
  }

  protected setOff(d: Doing, act: Activity): void {
    const s = this.state;
    const step = act.steps[d.step]!;
    const b = s.body;
    s.butterfly = null;
    let to: Pt;
    d.spot = null;
    if (step.at === 'who') {
      const n = s.neighbours.find((x) => x.id === d.who)!;
      const side = b.x < n.x ? -1 : 1;
      to = [side, -side].map((k) => ({ x: n.x + k * 50, y: n.y + 5 })).find((p) => walkable(p) && !taken(p, this.things)) ?? { x: n.x, y: n.y + 34 };
    } else if (step.at === 'near') {
      to = this.dashPoint() ?? b;
      if (step.run) s.butterfly = { x: to.x, y: to.y };
    } else if (step.at === 'thing' || step.at === 'site') {
      const at = step.at === 'site' ? s.growth.project : creation(s, d.id === 'own' ? pastime(s.growth, d.thing)?.using : d.thing);
      // Someone else may have finished it off, or it may have fallen down on the way.
      if (!at) return this.choose();
      to = step.at === 'site' ? { x: at.x - 30, y: at.y + 14 } : beside(at, step.pose);
      if (!walkable(to)) to = { x: at.x, y: at.y + 14 };
    } else if (step.at === 'bot') {
      const at = botAt(s);
      to = [26, -26].map((k) => ({ x: at.x + k, y: at.y + 4 })).find((p) => walkable(p) && !taken(p, this.things)) ?? { x: at.x, y: at.y + 18 };
    } else if (d.id === 'lookin') {
      const at = s.lost?.grave ?? s.lost;
      if (!at) return this.choose();
      to = { x: at.x - 42, y: at.y + 10 };
    } else if (step.at === 'here') {
      if (d.id !== 'shelter') return this.arrive(d, 0.2);
      d.spot = this.nearestDry();
      to = SPOTS[d.spot];
      const own = roofs(s).sort((p, q) => away(p, b) - away(q, b))[0];
      if (own && away(own, b) < away(to, b)) { d.spot = null; d.thing = own.id; to = beside(own, 'sit'); }
    } else {
      d.spot = step.at === 'woods' ? WOODS[Math.floor(this.rng.next() * WOODS.length)]! : step.at;
      to = SPOTS[d.spot];
    }
    this.routeTo(to, d.spot);
    d.stage = 'walk';
  }
  protected nearestDry(): SpotId {
    const { body, hours } = this.state;
    const usable = DRY.filter((id) => id !== 'cafeTable' && id !== 'armchair' || openNow(this.state, SPOTS[id].place ?? 'house', hours % 24));
    return usable.reduce((a, b) => (away(SPOTS[b], body) < away(SPOTS[a], body) ? b : a));
  }

  protected routeTo(to: Pt, spot: SpotId | null): void {
    const s = this.state;
    const b = s.body;
    const stand = spot ? SPOTS[spot] : null;
    const into = stand && 'in' in stand ? stand.in : null;
    if (into && b.inside === into) { s.route = [{ x: to.x, y: to.y }]; return; }
    const from = b.inside ? DOORS[b.inside] : b;
    const goal = into ? DOORS[into] : to;
    s.route = b.inside ? [{ ...from, inside: null }] : [];
    const off = outOnIt(from) ? SPOTS.willow : null;
    if (off) s.route.push({ x: off.x, y: off.y });
    s.route.push(...findPath(off ?? from, goal, this.things));
    if (into) s.route.push({ ...goal, inside: into }, { x: to.x, y: to.y });
  }

  protected walk(d: Doing): void {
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
        b.heading = atan2(next.y - b.y, next.x - b.x);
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

    if (d.who && this.together(d)) {
      const n = s.neighbours.find((x) => x.id === d.who)!;
      const gone = n.home || d.chased >= 3;
      if (away(n, b) > 75 || n.home) {
        if (gone) {
          s.lastDone[`chat:${d.who}`] = s.hours - 3;
          if (d.id === 'own') s.lastDone[`own:${d.thing}`] = s.hours - 3;
          const name = villager(d.who).name;
          this.choose();
          this.think([`Aw. Missed ${name}.`]);
          return;
        }
        d.chased++;
        return this.setOff(d, actOf(s, d.id, d.thing));
      }
    }
    // It has walked off while he was on his way.
    if (actOf(s, d.id, d.thing).steps[d.step]?.at === 'bot' && away(botAt(s), b) > 70) {
      if (d.chased++ < 6) return this.setOff(d, actOf(s, d.id, d.thing));
      s.lastDone[d.id] = s.hours - 1;
      this.choose();
      this.think(['It’s quicker than me. I MADE it quicker than me.']);
      return;
    }
    this.arrive(d, 1.1);
    d.left -= budget / pace;
  }
  /** Is this the part he does with somebody? */
  protected together(d: Doing): boolean { return actOf(this.state, d.id, d.thing).steps[d.step]?.at === 'who'; }
  protected arrive(d: Doing, pause: number): void {
    const b = this.state.body;
    d.stage = 'arrive';
    d.left = d.total = pause;
    if (d.spot) b.heading = SPOTS[d.spot].face;
    else if (BOT_ACTS.has(d.id)) { const at = botAt(this.state); b.heading = atan2(at.y - b.y, at.x - b.x); }
    else if (d.thing || d.id === 'build') {
      const pose = actOf(this.state, d.id, d.thing).steps[0]!.pose;
      b.heading = pose === 'sit' || pose === 'cheer' || pose === 'stargaze' || d.id === 'shelter' ? Math.PI / 2 : -Math.PI / 2 + 0.6;
    }
    if (d.who && this.together(d)) {
      const n = this.state.neighbours.find((x) => x.id === d.who)!;
      b.heading = atan2(n.y - b.y, n.x - b.x);
      n.heading = b.heading + Math.PI;
      n.talking = 40;
    }
    b.pose = 'idle';
  }
  protected perform(d: Doing, act: Activity): void {
    const step = act.steps[d.step]!;
    d.stage = 'perform';
    d.left = d.total = this.rng.range(...step.secs);
    this.state.body.pose = d.spot === 'oakShelter' ? 'shelter' : step.pose;
    if (d.who && d.id === 'chat') {
      const v = villager(d.who);
      this.think([...step.think, `${v.name} knows a lot about ${v.topics[Math.floor(this.rng.next() * v.topics.length)]!}.`]);
    } else this.think(step.think);
    if (d.id === 'lookin') sitBy(this.state);
    if (d.id === 'chat' && d.who) sitDown(this.state, d.who);
    if (d.id === 'read') openBook(this.state);
    if (d.id === 'mail' && d.step === 1) openPost(this.state);
    if (d.id === 'donate') sitOver(this.state);
    if ((d.id === 'teachbot' || d.id === 'watchbot') && d.step === 0) sitWithBot(this.state, d.id);
    if (d.id === 'sleep' && d.step === 0) this.writeUp();
  }
  /** Last thing before lights out. */
  protected writeUp(): void {
    const s = this.state;
    s.rng = this.rng.state;
    const entry = writeDiary(s);
    if (!entry) return;
    s.diary.push(entry);
    sleepOnIt(s, this.mark);
    if (s.diary.length > DIARY_PAGES) s.diary.shift();
    s.today = [];
    s.sky = { sun: 0, cloud: 0, rain: 0, fog: 0, snow: 0 };
    if (!s.growth.want) ask(s, { kind: readyToKeep(s) ? 'remember' : 'reflect', subject: null, question: null, theme: null });
  }
  protected react(d: Doing, act: Activity): void {
    const s = this.state;
    const chance = odds(s, act, d.thing);
    let roll = this.rng.next() * chance.reduce((a, b) => a + b, 0);
    d.outcome = Math.max(0, chance.findIndex((w) => w > 0 && (roll -= w) <= 0));
    let o: Outcome = act.outcomes[d.outcome]!;
    if (d.id === 'fish' && !s.me && o.gain?.hunger && canHunt(s, 'fish') && look(s, this.rng, 'fish', this.mark, (t) => this.think([t]))) { d.outcome = act.outcomes.length - 1; o = act.outcomes[d.outcome]!; }
    // There is no answer.
    if (d.who && d.who === s.lost?.who) o = { weight: 1, pose: 'idle', joy: -0.05, think: ['…Fergus?', '…', 'Hello?'] };
    d.stage = 'react';
    d.left = d.total = this.rng.range(3.2, 4.4);
    s.body.pose = GAITS.includes(o.pose) ? 'shelter' : o.pose;
    if (s.body.pose === 'cheer' || s.body.pose === 'wave') s.body.heading = d.who ? s.body.heading : Math.PI / 2;
    this.think(o.think);
    this.give(o.gain ?? {});
    s.spirits = clamp(s.spirits + o.joy, -1);
    this.remember(d, act, o);
  }

  protected remember(d: Doing, act: Activity, o: Outcome): void {
    const s = this.state;
    s.lastDone[d.who ? `chat:${d.who}` : act.id] = s.hours;
    if (d.thing) s.lastDone[`${act.id}:${d.thing}`] = s.hours;
    s.timesDone[act.id] = (s.timesDone[act.id] ?? 0) + 1;
    const spot = act.steps.map((st) => st.at).find((at) => at in SPOTS) as SpotId | undefined;
    const where = spot ? SPOTS[spot].place : null;
    // Affection drifts toward how a place has actually treated him.
    if (where) s.placeLove[where] = clamp((s.placeLove[where] ?? 0) * 0.975 + o.joy * 0.09, -0.6);
    const ate = act.food && (act.id !== 'fish' || o.gain?.hunger) ? act.food : null;
    if (ate) {
      // Born with a sweet tooth, but how a meal turns out, and how much he needed it, moves his tastes for good.
      const was = s.foodLove[ate] ?? 0;
      s.foodLove[ate] = clamp(was + (TASTE[ate] * 0.55 + o.joy * 0.9 + (1 - s.needs.hunger) * 0.25 - was) * 0.12, -0.5);
    }
    const invented = d.id === 'own' ? pastime(s.growth, d.thing) : null;
    const first = invented ? invented.times === 0 : s.timesDone[act.id] === 1;
    const outcomeKey = `${act.id}:${d.outcome}`;
    s.tally[outcomeKey] = (s.tally[outcomeKey] ?? 0) + 1;
    let extra: LifeEvent['extra'] = null;
    let text = o.note;
    let value = o.joy;
    if (d.who && d.who !== s.lost?.who) {
      const v = villager(d.who);
      const before = s.friends[d.who];
      s.friends[d.who] = clamp(before + 0.055 * (1 - before));
      if (before < 0.02) { extra = 'met'; text = `He met ${v.name}, the ${v.job}, properly for the first time.`; }
      else if (before < 0.35 && s.friends[d.who] >= 0.35) { text = `He and ${v.name} became friends.`; value = 0.5; extra = 'friends'; }
      else if (before > 0.35 && this.rng.next() < 0.22 && !riftWith(s, d.who)) {
        extra = 'gift';
        text = `${v.name} saved him a treat.`;
        value = 0.5;
        this.give({ hunger: 0.18 });
        this.think([`${v.name} saved this for ME?`]);
      }
    }
    const share = o.weight / act.outcomes.reduce((sum, x) => sum + x.weight, 0);
    const event: Omit<LifeEvent, 'hours'> = {
      id: act.id, outcome: d.outcome, who: d.who, extra, joy: value, note: text ?? null, first,
      n: s.tally[outcomeKey], rarity: 1 - share * (act.rare ?? 1), ...(invented ? { what: invented.name } : {}),
    };
    this.record(event);
    learn(s, this.rng, d, o, this.mark);
    this.followUp(d);
  }
  /** What it leads to. */
  protected followUp(d: Doing): void {
    const s = this.state;
    learned(s, d);
    if (d.id === 'wish') goesDown(s, 'coin', false);
    if (d.id === 'tinker') tinker(s, this.rng, this.mark);
    else if (d.id === 'scheme') hatch(s, this.rng, this.mark);
    else if (d.id === 'aim') carryOn(s, this.rng, d, this.mark, (t) => this.think([t]));
    else if (d.id === 'dairy') start(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'wheel') makeWheel(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'stitch') sew(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'mail') foldPost(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'guide') tieOn(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'tryroots') tryRoots(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'rootnap') sleptOut(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'hang') hang(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'pot') potUp(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'riddle') chalkUp(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'guesses') lookAt(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'jar') fetchJar(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'mendbot') mendBot(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'teachbot') taughtBot(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'windbot') windBot(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'watchbot') watchedBot(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'patbot') patBot(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'snowman') rollSnowman(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'campfire') byTheFire(s, this.mark, (t) => this.think([t]));
    else if (GOES[d.id]) {
      const think = (t: string): void => this.think([t]);
      went(s);
      if (d.id === 'listen') listen(s, this.rng, this.mark, think);
      else if (d.id === 'trade') trade(s, this.rng, this.mark, think);
      else if (d.id === 'contest') enter(s, this.rng, this.mark, think);
      else celebrate(s, this.mark, think);
    }
    else if (d.id === 'furnish') furnish(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'arrange') arrange(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'donate') putAway(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id !== 'fish' && HUNTS[d.id]) look(s, this.rng, d.id, this.mark, (t) => this.think([t]));
    else if (d.id === 'feed') feed(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'knead') knead(s, this.mark, (t) => this.think([t]));
    else if (d.id === 'loaf') bakeLoaf(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'tend') tend(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'pastry') bake(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'kite') makeKite(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'fly') flyKite(s, this.rng, this.mark, (t) => this.think([t]));
    else if (d.id === 'vigil') attempt(s, this.rng, this.ways);
    else if (d.id === 'watchwell') watched(s);
    else if (d.id === 'taste') taste(s, this.mark, (t) => this.think([t]));
    else {
      if (d.id === 'chat' && d.who && partWays(s, d.who, this.mark, (t) => this.think([t]))) return;
      // Before anything is said, since holding something out is easier than starting.
      if (d.id === 'chat' && d.who) handOver(s, d.who, this.mark, (t) => this.think([t]));
      if (d.id === 'chat' && d.who) breakBread(s, d.who, this.mark, (t) => this.think([t]));
      if (d.id === 'chat' && d.who && !s.me) speakOfBot(s, d.who, this.mark, (t) => this.think([t]));
      if (d.id === 'chat' && d.who && !s.me) speakOfRoots(s, d.who, this.mark, (t) => this.think([t]));
      if (d.id === 'chat' && d.who && !s.me) speakOfHat(s, d.who, this.mark, (t) => this.think([t]));
      if (d.id === 'chat' && d.who && talked(s, this.rng, d.who, this.mark, (t) => this.think([t]))) return;
      if (d.id === 'chat' && d.who && d.who !== s.lost?.who && present(s, this.rng, d.who, this.mark, (t) => this.think([t]))) return;
      if (d.id === 'chat' && d.who && !s.me && confide(s, this.rng, d.who, this.mark, (t) => this.think([t]))) return;
      if (d.id === 'chat' && d.who && d.who !== s.lost?.who) share(s, d.who, this.mark, (t) => this.think([t]));
      if (d.id === 'chat' && d.who && !s.me) { const n = s.neighbours.find((x) => x.id === d.who)!; if (!n.down && !n.home) strike(s, { of: 'where', who: d.who, x: n.x, y: n.y }); }
      if (d.id === 'chat' && d.who && d.who !== s.lost?.who) handRound(s, d.who, this.mark, (t) => this.think([t]));
      if (d.id === 'chat' && d.who) letSlip(s, d.who, this.rng, this.ways);
      if (d.id === 'fish') emptyRiver(s, this.ways);
      if (d.id === 'lookin') leaveKite(s, this.rng, this.mark, (t) => this.think([t]));
      if (d.id === 'read') shutBook(s, this.mark, (t) => this.think([t]));
      if (d.id === 'read' || d.id === 'atlas') openRoom(s, this.mark, (t) => this.think([t]));
      noted(s, this.rng, d, this.mark);
    }
  }
  /** Everything worth knowing about goes through here: the diary, his memory and whoever is listening. */
  protected record(e: Omit<LifeEvent, 'hours'>): void {
    const s = this.state;
    const event: LifeEvent = { ...e, hours: s.hours };
    if (e.id !== 'sleep') s.today.push(event);
    this.onEvent?.(event);
    if (!e.note) return;
    stir(s, e.joy, e.note);
    s.memories.push({ hours: s.hours, act: e.id, text: e.note, value: e.joy });
    if (s.memories.length > 120) s.memories.shift();
  }

  // ---- Help from outside: only ever these kinds, already checked, and all but the last only while he still wants it
  private wanted(id: number, kind: Want['kind']): Want | null {
    const w = this.state.growth.want;
    return w && w.id === id && w.kind === kind ? w : null;
  }
  offerInterest(id: number, name: string, questions: string[]): boolean {
    const w = this.wanted(id, 'interest');
    if (!w?.theme) return false;
    this.state.growth.want = null;
    take(this.state, this.rng, w.theme, { name, questions }, this.mark);
    return true;
  }
  /** True even if there was nothing new in them: he has still stopped wondering, and every page has to know. */
  offerFacts(id: number, facts: readonly Fact[]): boolean {
    const w = this.wanted(id, 'research');
    if (!w) return false;
    this.state.growth.want = null;
    discovered(this.state, w, facts, this.mark);
    return true;
  }
  offerDesign(id: number, raw: unknown): boolean {
    const design = this.wanted(id, 'design') && checkDesign(raw);
    if (!design) return false;
    this.state.growth.want = null;
    this.state.growth.idea = design;
    return true;
  }
  offerPastime(id: number, raw: unknown): boolean {
    const notion = this.wanted(id, 'pastime') && checkNotion(raw, this.state);
    if (!notion) return false;
    this.state.growth.want = null;
    this.state.growth.notion = notion;
    return true;
  }
  offerProgram(id: number, raw: unknown): boolean {
    const draft = this.wanted(id, 'program') && checkProgram(raw);
    if (!draft) return false;
    this.state.growth.want = null;
    this.state.growth.draft = draft;
    return true;
  }
  offerScheme(id: number, raw: unknown): boolean {
    const scheme = this.wanted(id, 'aim') && checkScheme(raw, this.state);
    if (!scheme) return false;
    this.state.growth.want = null;
    this.state.growth.doings.scheme = scheme;
    return true;
  }
  offerPage(id: number, day: number, lines: string[], belief: unknown = null): boolean {
    const page = this.state.diary.at(-1);
    if (!this.wanted(id, 'reflect') || !page || page.day !== day || lines.length === 0) return false;
    this.state.growth.want = null;
    page.text = lines;
    page.helped = true;
    const notice = checkNotice(belief);
    if (notice) believe(this.state, notice, WEIGHT.thought, this.mark);
    return true;
  }
  /** A fuller telling of a day he has already written down. It must be of exactly what he jotted, and it changes nothing he does. */
  offerTold(day: number, jotted: string, lines: string[], telling = 1): boolean {
    const page = this.state.diary.find((p) => p.day === day);
    if (!page || (page.told && (page.telling ?? 1) >= telling) || page.helped || page.text.join(' ') !== jotted || lines.length < 2 || lines.length > 7 || lines.some((l) => plain(l, 230) !== l)) return false;
    page.told = lines;
    if (telling > 1) page.telling = telling;
    return true;
  }
  /** The words of a note he has left. This changes nothing he does either. */
  offerNote(hours: number, spot: string, words: string): boolean { return tellNote(this.state, hours, spot, words); }
  /** Better words for something he has wished, and later on, that it has been settled. Neither changes what he does. */
  offerWish(id: number, words: unknown): boolean { return rewordWish(this.state, id, words); }
  /** And for something he dreamed. */
  offerDream(id: number, words: unknown): boolean { return rewordDream(this.state, id, words); }
  /** What he makes of the thing that matters most to him just now, and what he feels like doing about it. */
  offerStory(id: number, words: unknown, lean: unknown, peace: unknown): boolean { return tellStory(this.state, id, words, lean, peace); }
  /** What he and a neighbour say to each other, once they have sat down to it. */
  offerTalk(id: number, key: string, lines: unknown, left: unknown, kept: unknown): boolean {
    const s = this.state;
    const secs = sayIt(s, id, key, lines, left, kept);
    if (secs === null) return false;
    s.doing!.left = s.doing!.total = secs;
    speak(s, 0, (line) => this.think([line]));
    return true;
  }
  /** What he makes of the page in front of him, once he has sat down with it. */
  offerPassage(id: number, book: string, part: number, name: unknown, made: unknown, felt: unknown, whole: unknown, about: unknown, belief: unknown, then: unknown): boolean {
    if (!readIt(this.state, id, book, part, name, made, felt, whole, about, belief, then)) return false;
    this.think([`“${name}.” Right then.`]);
    return true;
  }
  /** What becomes of the thing he has found, and what he writes on the label. */
  offerLabel(id: number, thing: string, fate: unknown, words: unknown): boolean { return decideOn(this.state, id, thing, fate, words); }
  /** What his robot is for, what one part of it does, or what he makes of how it is getting on. */
  offerRobot(id: number, answer: unknown): boolean { return settleBot(this.state, id, answer); }
  /** What he says to Fergus, sitting by him. */
  offerNews(id: number, lines: unknown): boolean { return tellHim(this.state, id, lines); }
  offerWishOver(id: number): boolean { return letGo(this.state, id); }
  offerKeeps(id: number, stories: unknown, gist: unknown, belief: unknown = null): boolean {
    if (!this.wanted(id, 'remember') || !keep(this.state, stories, gist, this.mark)) return false;
    this.state.growth.want = null;
    const notice = checkNotice(belief);
    if (notice) believe(this.state, notice, WEIGHT.thought, this.mark);
    return true;
  }
  /** A neighbour dies, where they are. Nobody is told. */
  offerDeath(who: unknown): boolean {
    const s = this.state;
    const n = s.neighbours.find((x) => x.id === who);
    if (!n || s.lost) return false;
    Object.assign(n, { down: 'lying', home: false, walking: false, talking: 0, visit: null, route: [] });
    s.lost = { who: n.id, since: s.hours, x: n.x, y: n.y, grave: null, minds: {} };
    return true;
  }
  /** From now on, whatever goes down the well goes somewhere. */
  offerWell(): boolean {
    if (this.state.below) return false;
    this.state.below = newBelow(this.state.hours);
    return true;
  }
  /** Nobody has done it since he died, whatever it was. */
  offerCalling(): boolean {
    const s = this.state;
    if (s.calling || !s.below || !s.lost?.grave) return false;
    s.calling = newCalling(s.hours, s.rng);
    return true;
  }
  /** Words from the town's owner. Each letter is heard once. */
  offerWord(letter: number, raw: unknown): boolean {
    const w = checkWord(raw);
    if (!w || !Number.isInteger(letter) || letter <= this.state.growth.letter) return false;
    this.state.growth.letter = letter;
    hear(this.state, this.rng, w, this.mark);
    return true;
  }
  /** A real letter from them, left on his doorstep. It counts as a letter like any other, so none comes twice. */
  offerPost(letter: number, lines: string[]): boolean {
    const g = this.state.growth;
    if (!Number.isInteger(letter) || letter <= g.letter || !deliver(this.state, letter, lines)) return false;
    g.letter = letter;
    return true;
  }
  /** What he makes of whoever wrote it. */
  offerFriend(id: number, made: unknown, felt: unknown, picture: unknown, ask: unknown): boolean { return meet(this.state, id, made, felt, picture, ask, this.mark, (t) => this.think([t])); }
  protected finish(d: Doing, _act: Activity): void {
    if (d.who) this.state.neighbours.find((n) => n.id === d.who)!.talking = 0;
    this.state.doing = null;
  }

  // ---- Everyone else -----------------------------------------------------------------
  /** Each neighbour takes their turn, then Biscuit does. */
  protected live(ticks: number): void {
    this.folk ??= makeFolk(Simulation, this.state);
    for (const f of this.folk) f.turn(this.ticks, ticks);
  }
}

/** Where to be to make use of something: on it, under it, or in front of it. */
const beside = (c: Creation | Project, pose: Pose): Pt => (pose === 'sit' || pose === 'cheer' || pose === 'stargaze' ? { x: c.x + (sittable(c.design.parts)?.x ?? -10), y: c.y + 4 } : { x: c.x - 28, y: c.y + 14 });

function grownFrom(s: SimState): Growth {
  const g = newGrowth(s.hours);
  const did = (...ids: string[]): number => 1 - exp(-ids.reduce((n, id) => n + (s.timesDone[id] ?? 0), 0) / 140);
  const past: Partial<Growth['skills']> = {
    fishing: did('fish'), throwing: did('stones'), digging: did('dig', 'bins'), reading: did('read', 'atlas'), dancing: did('dance'), talking: did('chat'), cooking: did('toast'),
    noticing: did('explore', 'stars', 'telescope', 'sniff', 'butterfly', 'fireflies'),
  };
  for (const [k, v] of Object.entries(past) as [keyof Growth['skills'], number][]) g.skills[k] = Math.max(g.skills[k], v);
  return g;
}

function fresh(seed: number): SimState {
  const hours = CONFIG.time.startHour;
  return {
    version: 1, hours, rng: seed, weather: { kind: 'sun', until: hours + 6 },
    body: { x: 500, y: 560, heading: Math.PI / 2, pose: 'idle', mood: 'content', travelled: 0, inside: null },
    needs: { hunger: 0.5, energy: 0.92, fun: 0.6, social: 0.6, comfort: 0.8, curiosity: 0.55 },
    spirits: 0.1, doing: null, aside: null, route: [], thought: { text: 'Good morning, Mossbell.', n: 0 }, butterfly: null, nextWhim: hours + 0.3,
    lastDone: {}, timesDone: {}, placeLove: { bakery: 0.12 }, foodLove: {},
    friends: { marnie: 0, otto: 0, wren: 0, fergus: 0, tam: 0 }, lastGreeted: {}, memories: [], today: [], sky: { sun: 0, cloud: 0, rain: 0, fog: 0, snow: 0 }, tally: {}, diary: [], diaryUsed: {}, growth: newGrowth(hours),
    neighbours: VILLAGERS.filter((v) => v.id !== WHO).map((v) => {
      const slot = slotAt(v, hours);
      return { id: v.id, x: slot[1].x, y: slot[1].y, heading: slot[1].face, travelled: 0, walking: false, home: slot[2] ?? false, slot: v.day.indexOf(slot), talking: 0, route: [] };
    }),
  };
}
