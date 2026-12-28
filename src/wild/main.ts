import 'pixi.js/unsafe-eval';
import { Application, Container } from 'pixi.js';
import '@fontsource-variable/grandstander';
import '../style.css';
import './wild.css';
import { Live, REPO } from '../live';
import { Air } from '../render/air';
import { BiscuitView } from '../render/biscuit';
import { SIGNPOST } from '../render/finds';
import { daylight, TownView } from '../render/town';
import { VillagerView } from '../render/villager';
import { FIND_AT, FIND_NAMES, findLetter, type FindKind } from '../sim/beyond';
import { entranced } from '../sim/calling';
import { dayOf, formatHour, hourOf } from '../sim/clock';
import { place, type Pt } from '../sim/town';
import { villager, VILLAGERS, type VillagerId } from '../sim/villagers';
import { TICK_MS } from '../timeline';
import { Bubble, doingNow, neighbourBubble } from '../ui/watch';
import { Game, GOOD_AT, KINDS, level, newKept, reopen, SKILLS, type HeroKind } from './game';
import { BERRIES, BOARD, BRAZIERS, CHEST, EDGE, FIRE, GATE, HIVE, HUM_STONE, LAND, MOSS, PAGES, RUIN, WORD_STONE } from './land';
import { howMany, questsFor, type Quest } from './quests';
import { HeroView, WildView } from './view';

const KEEP = 'mossbell.wild.v1';
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
const far = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const isOwner = (): boolean => { try { return localStorage.getItem('mossbell.owner') === 'yes'; } catch { return false; } };
/** How long to wait for something sent home to be on its way before giving it back. */
const LOST_AFTER = 45 * 60_000;
const PUT: Record<FindKind, string> = { honey: 'by Biscuit’s front door', stone: 'on Stargazing hill', lantern: 'by the well', hush: 'on the edge of the well' };

async function main(): Promise<void> {
  const app = new Application();
  await app.init({ resizeTo: window, antialias: true, autoDensity: true, background: 0x87a25c, resolution: Math.min(2, devicePixelRatio || 1), preference: 'webgl' });
  $('stage').append(app.canvas);
  const live = new Live();
  const town = new TownView();
  const wild = new WildView(town.objects, town.glowTexture);
  town.root.addChildAt(wild.ground, 1);
  const air = new Air(town.glowTexture);
  const biscuit = new BiscuitView();
  const folk = VILLAGERS.map((v) => new VillagerView(v.id));
  const hero = new HeroView();
  town.objects.addChild(biscuit.root, hero.root, ...folk.map((f) => f.root));
  const world = new Container();
  world.addChild(town.root, wild.glows, air.root);
  app.stage.addChild(world);

  let game: Game | null = null;
  const save = (): void => { if (game) try { localStorage.setItem(KEEP, JSON.stringify(game.k)); } catch { /* it lasts until the page is closed */ } };
  setInterval(save, 4000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('pagehide', save);

  // ---- Saying things
  let toastLeft = 0;
  const toast = (text: string): void => { $('toast').textContent = text; $('toast').classList.add('show'); toastLeft = Math.max(2.6, text.length * 0.06); };
  const open = (id: 'sheet' | 'journal', on: boolean): void => { $(id).hidden = !on; if (id === 'journal') $('open-journal').setAttribute('aria-expanded', String(on)); if (on) { $(id === 'sheet' ? 'journal' : 'sheet').hidden = true; release(); } };
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.textContent = text; return e; };
  const choice = (label: string, can: boolean, go: () => void): HTMLButtonElement => { const b = el('button', label); b.type = 'button'; b.disabled = !can; b.addEventListener('click', go); return b; };
  const row = (...all: HTMLElement[]): HTMLElement => { const d = el('div'); d.className = 'doing'; d.append(...all); return d; };
  const show = (title: string, ...body: HTMLElement[]): void => { $('sheet-title').textContent = title; $('sheet-body').replaceChildren(...body); open('sheet', true); };
  for (const id of ['sheet', 'journal'] as const) $(`${id}-close`).addEventListener('click', () => open(id, false));

  const quests = (): Quest[] => (live.sim ? questsFor(live.sim.state) : []);
  const today = (): number => Math.floor((live.sim?.state.hours ?? 0) / 24);
  const task = (q: Quest): HTMLElement[] => { const p = game!.progress(q); return [el('h3', q.title), el('p', q.why), el('small', p.done ? 'Done. There’ll be something new tomorrow.' : `${q.job}. ${p.got} of ${q.needs}.`)]; };
  const board = (): void => {
    show('Wanted', ...quests().flatMap((q) => {
      const p = game!.progress(q);
      return [...task(q), ...(q.id !== 'friend' && !p.done && p.got >= q.needs ? [row(choice(`Hand it in for ${q.coins} coins`, true, () => { game!.finish(q); save(); board(); }))] : [])];
    }));
  };
  const fire = (): void => {
    const g = game!;
    show('The fire', el('p', 'Nothing comes near while it’s lit. You feel better just sitting here.'),
      row(choice('Rest', g.k.hearts < g.most, () => { g.k.hearts = g.most; open('sheet', false); toast('You wake up warm'); }),
        choice(`Cook berry stew (2 berries, you have ${g.k.berries})`, g.k.berries >= 2, () => { g.cook(); fire(); }),
        choice(`Make a green lantern (3 glow moss, you have ${g.k.moss})`, g.k.moss >= 3 && !g.k.bag.includes('lantern'), () => { g.lantern(); fire(); })));
  };
  const journal = (): void => {
    const g = game!;
    const { k } = g;
    const list = (title: string, ...lines: string[]): HTMLElement[] => [el('h3', title), ...lines.map((t) => el('p', t))];
    const home = el('a', 'Go and watch Biscuit instead');
    home.href = './';
    const last = el('p');
    last.append(home);
    $('journal-body').replaceChildren(...quests().flatMap(task),
      ...list('In your bag', `${k.coins} acorn coins, ${k.berries} pine berries, ${k.moss} glow moss, ${k.pages} loose pages, ${k.stew} berry stew`, ...k.bag.map((b) => `${cap(FIND_NAMES[b])}. It could go ${PUT[b]}.`)),
      row(choice('Eat some stew', k.stew > 0 && k.hearts < g.most, () => { g.eat(); journal(); })),
      ...list('Getting good at', ...SKILLS.map((x) => `${x === 'spoon' ? 'Spoon fighting' : cap(x)}, level ${level(k.xp[x])}`)),
      ...list('The real town', isOwner() ? 'You’re the owner, so one thing a town day can really go home with you.' : 'Things you leave in town stay in your own copy of it. Only the town’s owner can send Biscuit something for real.'), last);
  };
  $('open-journal').addEventListener('click', () => { if (!game) return; const on = $('journal').hidden; if (on) journal(); open('journal', on); });

  // ---- Carrying something home. The only way out of this game and into the real town, and it is a letter the owner posts.
  let mine: FindKind[] = [];
  const onItsWay = (kind: FindKind, since: number, at: number): boolean => {
    const s = live.sim!.state;
    return s.growth.beyond.things.some((f) => f.kind === kind && f.landed >= since) || s.growth.beyond.queue.some((q) => q.kind === kind) || !!live.file?.gifts.some((x) => x.kind === 'find' && x.args[1] === kind && live.file!.start + x.n * TICK_MS > at);
  };
  const bring = (kind: FindKind): void => {
    const { k } = game!;
    const s = live.sim!.state;
    const name = FIND_NAMES[kind];
    if (!isOwner() || !REPO) {
      show(cap(name), el('p', `Leave ${name} ${PUT[kind]}? It will stand in your own copy of the town. The real Biscuit won’t see it.`),
        row(choice('Leave it here', true, () => { k.bag = k.bag.filter((b) => b !== kind); mine.push(kind); open('sheet', false); toast(`You leave ${name} ${PUT[kind]}`); save(); })));
      return;
    }
    const wait = k.sent ? 'Something you sent is still on its way. One at a time.' : s.hours - s.growth.beyond.last < 24 ? 'Something turned up in town less than a day ago. Leave it till tomorrow.' : null;
    show(cap(name), el('p', wait ?? `This one is for real. Leave ${name} ${PUT[kind]}, and the real Biscuit may come across it. GitHub opens with a letter ready to send: press the green button there.`),
      row(choice('Leave it for Biscuit', !wait, () => {
        window.open(`https://github.com/${REPO}/issues/new?${new URLSearchParams({ title: 'To Biscuit', body: findLetter(kind) }).toString()}`, '_blank', 'noopener');
        k.bag = k.bag.filter((b) => b !== kind);
        k.sent = { kind, at: Date.now(), hours: s.hours };
        live.hurry();
        open('sheet', false);
        toast('Once it’s posted, it turns up in town in a little while');
        save();
      })));
  };
  const checkPost = (): void => {
    const sent = game?.k.sent;
    if (!sent || !live.sim) return;
    if (live.sim.state.growth.beyond.things.some((f) => f.kind === sent.kind && f.landed >= sent.hours)) { game!.k.sent = null; toast(`${cap(FIND_NAMES[sent.kind])} is really there, in the real town`); }
    else if (Date.now() - sent.at > LOST_AFTER && !onItsWay(sent.kind, sent.hours, sent.at)) { game!.k.sent = null; game!.carry(sent.kind); toast(`${cap(FIND_NAMES[sent.kind])} never got posted, so it’s back in your bag`); }
  };
  setInterval(checkPost, 5000);

  // ---- What is within reach
  interface Reach { at: Pt; r: number; label: string; go: () => void }
  const spoken: Partial<Record<VillagerId, number>> = {};
  const reach = (): Reach | null => {
    const g = game!;
    const { k } = g;
    const s = live.sim?.state;
    const day = today();
    const all: Reach[] = [{ at: BOARD, r: 74, label: 'Read the board', go: board }, { at: FIRE, r: 84, label: 'Sit by the fire', go: fire }];
    BERRIES.forEach((at, i) => { if (g.ripe('berry', i, day)) all.push({ at, r: 56, label: 'Pick berries', go: () => g.pick('berry', i, day) }); });
    MOSS.forEach((at, i) => { if (g.ripe('moss', i, day)) all.push({ at, r: 50, label: 'Pick moss', go: () => g.pick('moss', i, day) }); });
    PAGES.forEach((at, i) => { if (g.ripe('page', i, day)) all.push({ at, r: 50, label: 'Pick it up', go: () => g.pick('page', i, day) }); });
    BRAZIERS.forEach((at, i) => { if (!k.braziers[i]) all.push({ at, r: 64, label: 'Light it', go: () => g.light(i) }); });
    if (!g.gateOpen) all.push({ at: GATE, r: 80, label: 'Look at the gate', go: () => toast(`A stone gate, with three fire bowls carved on it. ${k.braziers.filter(Boolean).length} of them glow`) });
    all.push({ at: HIVE, r: 78, label: 'Take some honey', go: () => {
      if (k.picked.hive === day) toast('The bees are giving you a look. Come back tomorrow');
      else if (!g.carry('honey')) toast('You’ve already got a pot');
      else { k.picked.hive = day; toast('Wild honey. It smells of pine and smoke'); }
    } });
    if (!k.word) all.push({ at: WORD_STONE, r: 70, label: 'Read the stone', go: () => { k.word = true; g.learn('voice', 1); show('An old word', el('p', 'The marks on the stone aren’t letters. But when you look at them for long enough, you find you know how to say them. It’s a very quiet word.'), el('p', 'Press Hush, and everything near you that means you harm goes to sleep for a while.')); } });
    if (!k.stone) all.push({ at: HUM_STONE, r: 64, label: 'Lift the stone', go: () => { k.stone = true; g.carry('stone'); toast('It’s lighter than it looks, and it’s humming'); } });
    if (!k.chest) all.push({ at: CHEST, r: 66, label: 'Open the chest', go: () => { if (!k.warden) toast('The lid won’t move while the warden is up'); else { k.chest = true; k.coins += 30; g.carry('hush'); show('In the chest', el('p', '30 acorn coins, and a little bell with no middle. You shake it, and for a moment you can’t hear anything at all.')); } } });
    all.push({ at: SIGNPOST, r: 54, label: 'Read the sign', go: () => show('The signpost', el('p', 'One arm says Mossbell. The other says Beyond, and somebody small has scratched “WHAT’S OUT THERE?” under it.'), row(choice('Go and watch Biscuit', true, () => { save(); location.href = './'; }))) });
    if (s && k.x < EDGE) {
      for (const kind of k.bag) if (!mine.includes(kind)) all.push({ at: FIND_AT[kind], r: 96, label: `Leave ${FIND_NAMES[kind]}`, go: () => bring(kind) });
      for (const n of s.neighbours) if (!n.home && !n.down) all.push({ at: n, r: 74, label: `Talk to ${villager(n.id).name}`, go: () => talk(n.id) });
      if (!s.body.inside) all.push({ at: s.body, r: 70, label: 'Say hello to Biscuit', go: () => toast(`He looks straight through you. He’s ${doingNow(s)}, a long way off and right here`) });
    }
    return all.filter((a) => far(a.at, k) < a.r).sort((a, b) => far(a.at, k) - far(b.at, k))[0] ?? null;
  };
  const talk = (who: VillagerId): void => {
    const q = quests().find((x) => x.who === who);
    const { name } = villager(who);
    if (q && !game!.progress(q).done) {
      if (game!.finish(q)) { save(); toast(`${name} takes the berries. “Pine berries! I haven’t had these in years.”`); return; }
      toast(`${name}: “I wouldn’t say no to some pine berries. Three would do.”`); return;
    }
    const lines = [`${name}: “From out THERE? You want to be in before dark.”`, `${name}: “Funny. For a moment I thought somebody said something.”`, `${name}: “Mind the well, on your way past.”`];
    const i = spoken[who] = ((spoken[who] ?? -1) + 1) % lines.length;
    toast(lines[i]!);
  };

  // ---- Hands
  const act = (): void => {
    if (!game || !$('begin').hidden || !$('sheet').hidden) return;
    const angry = game.beasts.some((b) => (b.sees > 0 || b.asleep > 0) && far(b, game!.k) < 90);
    const r = angry ? null : reach();
    if (r) { r.go(); return; }
    const down = game.hit();
    if (down.length) game.seenOff(quests().find((q) => q.id === 'dark'), down.filter((b) => !b.warden).length);
  };
  const sneak = (): void => { if (game) game.sneaking = !game.sneaking; };
  $('act').addEventListener('click', act);
  $('sneak').addEventListener('click', sneak);
  $('shout').addEventListener('click', () => game?.hush());

  // Hold a finger anywhere and the hero walks that way. Keys do as well.
  const keys = new Set<string>();
  let finger: { id: number; x: number; y: number } | null = null;
  function release(): void { finger = null; keys.clear(); }
  app.canvas.addEventListener('pointerdown', (e) => { if (!finger) { finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; app.canvas.setPointerCapture(e.pointerId); } open('sheet', false); open('journal', false); });
  app.canvas.addEventListener('pointermove', (e) => { if (finger?.id === e.pointerId) { finger.x = e.clientX; finger.y = e.clientY; } });
  for (const t of ['pointerup', 'pointercancel'] as const) app.canvas.addEventListener(t, (e) => { if (finger?.id === e.pointerId) finger = null; });
  addEventListener('blur', release);
  const WAYS: Record<string, Pt> = { ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 } };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { open('sheet', false); open('journal', false); return; }
    if ((e.target as Element).closest('button, a, input') && (e.code === 'Space' || e.code === 'Enter')) return;
    if (!$('sheet').hidden || !game) return;
    if (WAYS[e.code]) { keys.add(e.code); e.preventDefault(); } else if (e.repeat) return;
    else if (e.code === 'Space' || e.code === 'KeyE') { act(); e.preventDefault(); } else if (e.code === 'KeyC') sneak(); else if (e.code === 'KeyQ') game.hush();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  const cam = { x: 0, y: 0, ready: false };
  const zoom = (): number => Math.max(innerWidth / 1500, innerHeight / 1100, Math.min(1.35, Math.max(1.05, innerWidth / 850)));
  const way = (): Pt => {
    if (!$('sheet').hidden) return { x: 0, y: 0 };
    if (finger) {
      const { k } = game!;
      const d = { x: finger.x - (world.x + k.x * world.scale.x), y: finger.y - (world.y + (k.y - 22) * world.scale.y) };
      const n = Math.hypot(d.x, d.y);
      return n < 16 ? { x: 0, y: 0 } : { x: (d.x / n) * Math.min(1, n / 60), y: (d.y / n) * Math.min(1, n / 60) };
    }
    let [x, y] = [0, 0];
    for (const c of keys) { x += WAYS[c]!.x; y += WAYS[c]!.y; }
    const n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n };
  };

  // ---- Beginning
  const begin = (g: Game): void => { game = g; $('begin').hidden = true; cam.ready = false; if (g.k.sent) live.hurry(); };
  const kept = reopen((() => { try { return localStorage.getItem(KEEP); } catch { return null; } })());
  if (kept) begin(new Game(kept));
  else {
    let picked: HeroKind = 'fox';
    const pick = (k: HeroKind, b: Element): void => { picked = k; $('kind-says').textContent = GOOD_AT[k]; for (const o of $('kinds').children) o.setAttribute('aria-pressed', String(o === b)); };
    for (const kind of KINDS) {
      const v = new HeroView();
      v.update(1, kind, { heading: 1.35, travelled: 0, walking: false, sneaking: false, swing: 0, ouch: 0 }, 1);
      v.root.scale.set(1.4);
      const b = el('button');
      b.type = 'button';
      b.append(app.renderer.extract.canvas({ target: v.root, resolution: 2 }) as HTMLCanvasElement, cap(kind));
      b.addEventListener('click', () => pick(kind, b));
      $('kinds').append(b);
      if (kind === 'fox') pick(kind, b);
    }
    $('begin').hidden = false;
    $('start').addEventListener('click', () => { begin(new Game(newKept(picked))); save(); toast('Hold anywhere to walk. The big button does whatever’s nearest'); });
  }

  // ---- Every frame
  live.start();
  const bubble = new Bubble();
  const theirs = VILLAGERS.map(() => neighbourBubble());
  let time = 0;
  let last = { x: 0, y: 0 };
  let filled = '';
  const text = (id: string, value: string): void => { const e = $(id); if (e.textContent !== value) e.textContent = value; };
  app.ticker.add((ticker) => {
    const dt = Math.min(0.05, ticker.deltaMS / 1000);
    time += dt;
    const here = live.run(() => { const { x, y } = live.sim!.state.body; last = { x, y }; });
    if ((toastLeft -= dt) < 0) $('toast').classList.remove('show');
    if (!live.sim || !here) { text('status', live.missing ? 'Mossbell isn’t there yet' : 'Looking for Mossbell…'); return; }
    const s = live.sim.state;
    const hour = hourOf(s.hours);
    const day = today();
    if (game) {
      const n = howMany(s);
      // A few more each night, and never more than the well has woken.
      const key = `${day}.${n}`;
      if (key !== filled) { filled = key; game.fill(n); }
      game.step(dt, way());
      if (game.said.length) toast(game.said.splice(0).join('. '));
    }
    const at: Pt = game?.k ?? { x: 2660, y: 1000 };
    const b = s.body;
    const x = last.x + (b.x - last.x) * live.part;
    const y = last.y + (b.y - last.y) * live.part;
    biscuit.root.position.set(x, y);
    biscuit.root.zIndex = b.inside ? place(b.inside).y + 0.5 : y;
    biscuit.update(dt, b.pose, b.mood, b.heading, b.travelled);
    s.neighbours.forEach((v, i) => folk[i]!.update(dt, v, time, entranced(s, v.id) ? 'entranced' : s.calling?.back.includes(v.id) ? 'back' : null));
    hero.root.visible = !!game;
    if (game) { hero.root.position.set(at.x, at.y); hero.root.zIndex = at.y + 0.2; hero.update(dt, game.k.kind, game, time); }

    const z = zoom();
    const [hw, hh] = [innerWidth / 2 / z, innerHeight / 2 / z];
    const k = cam.ready ? 1 - Math.exp(-dt * 5) : 1;
    cam.ready = true;
    cam.x += (Math.max(hw, Math.min(LAND.w - hw, at.x)) - cam.x) * k;
    cam.y += (Math.max(LAND.y + hh, Math.min(LAND.y + LAND.h - hh, at.y - 20)) - cam.y) * k;
    world.scale.set(z);
    world.position.set(innerWidth / 2 - cam.x * z, innerHeight / 2 - cam.y * z);
    air.update(dt, time, s.weather.kind, hour, { x: cam.x - hw, y: cam.y - hh, w: hw * 2, h: hh * 2 }, s.butterfly, at);
    town.update(app, dt, time, hour, air.tint, b.inside, b.pose === 'sleep', { x, y }, s, mine);
    const light = daylight(hour);
    const dark = 1 - (((light >> 16) & 255) * 0.35 + ((light >> 8) & 255) * 0.5 + (light & 255) * 0.15) / 255;
    if (game) wild.update(game, day, dark, time);

    const over = (p: Pt, up: number): [number, number] => [world.x + p.x * z, world.y + (p.y - up) * z - 10];
    const seen = (p: Pt): boolean => Math.abs(p.x - cam.x) < hw + 40 && Math.abs(p.y - cam.y) < hh + 40;
    bubble.update(dt, seen({ x, y }) ? s.thought : null, ...over({ x, y }, b.pose === 'sleep' ? 44 : 74));
    s.neighbours.forEach((v, i) => theirs[i]!.update(dt, v.home || v.down || !seen(v) ? null : s.folk?.[v.id]?.thought ?? null, ...over(v, 74)));
    Bubble.arrange([bubble, ...theirs]);

    const inRuin = at.x > RUIN.x && at.x < RUIN.x + RUIN.w && at.y > RUIN.y && at.y < RUIN.y + RUIN.h;
    text('place', at.x < EDGE ? 'Mossbell' : inRuin ? 'The quiet ruin' : 'The Lands Beyond');
    text('status', `Day ${dayOf(s.hours)}, ${formatHour(hour)}. Biscuit is ${doingNow(s)}`);
    if (!game) return;
    const { hearts } = game.k;
    const full = `${hearts}/${game.most}`;
    if ($('hearts').dataset.at !== full) { $('hearts').dataset.at = full; $('hearts').setAttribute('aria-label', `${hearts} of ${game.most} hearts`); const none = el('i', '♥'.repeat(Math.max(0, game.most - hearts))); $('hearts').replaceChildren('♥'.repeat(hearts), none); }
    const angry = game.beasts.some((v) => (v.sees > 0 || v.asleep > 0) && far(v, at) < 90);
    text('act', (!angry && reach()?.label) || 'Swing');
    $('sneak').setAttribute('aria-pressed', String(game.sneaking));
    $('shout').hidden = !game.k.word;
    $<HTMLButtonElement>('shout').disabled = game.hushIn > 0;
  });
  if (import.meta.env.DEV) Object.assign(window, { wild: { live, get game() { return game; }, app } });
}
void main();
