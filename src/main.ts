// Lets Pixi run on hosts whose security policy forbids building functions from strings.
import { entranced, speaking } from './sim/calling';
import 'pixi.js/unsafe-eval';
import { Application, Container, RendererType } from 'pixi.js';
import '@fontsource-variable/grandstander';
import '@fontsource/gochi-hand/latin-400.css';
import './style.css';
import { CONFIG } from './config';
import { Air } from './render/air';
import { Film } from './render/film';
import { BiscuitView } from './render/biscuit';
import { Camera } from './render/camera';
import { CHALK } from './render/chalk';
import { TownView } from './render/town';
import { VillagerView } from './render/villager';
import { Live } from './live';
import { offerMove } from './save';
import { perch } from './render/creations';
import { recapFrom } from './sim/away';
import { seasonOf } from './sim/calendar';
import { dayOf, formatHour, hourOf } from './sim/clock';
import { MOODS } from './sim/poses';
import { creation } from './sim/growth';
import { placeOf } from './sim/spots';
import { place, PLACES, WELL } from './sim/town';
import { lies } from './sim/aims';
import { VILLAGERS } from './sim/villagers';
import { AskPanel } from './ui/ask';
import { Book, duration, Return } from './ui/book';
import { CharacterSheet } from './ui/sheet';
import { SoundPanel } from './ui/sound';
import { Bubble, Card, doingNow, Label, neighbourBubble } from './ui/watch';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const pressed = (el: Element, on: boolean): void => el.setAttribute('aria-pressed', String(on));
const WEATHER = { sun: 'clear', cloud: 'cloudy', rain: 'rain', fog: 'fog', snow: 'snow' } as const;

async function start(): Promise<void> {
  const app = new Application();
  await app.init({
    resizeTo: window, antialias: true, autoDensity: true, background: 0xa3b86c,
    resolution: Math.min(2, window.devicePixelRatio || 1), preference: 'webgl',
  });
  $('stage').append(app.canvas);

  const live = new Live();
  const town = new TownView();
  const air = new Air(town.glowTexture);
  const biscuit = new BiscuitView();
  const neighbours = VILLAGERS.map((v) => new VillagerView(v.id));
  town.objects.addChild(biscuit.root, ...neighbours.map((n) => n.root));
  const world = new Container();
  world.addChild(town.root, air.root);
  const screen = new Container();
  screen.addChild(world);
  app.stage.addChild(screen);
  // The light and the blur. With ?plain on the address, or on a device that can't draw them, the town is left flat.
  const film = app.renderer.type === RendererType.WEBGL && !new URLSearchParams(location.search).has('plain') ? new Film(screen, world, town, [biscuit.root, ...town.robot.moving, ...neighbours.map((n) => n.root)]) : null;

  // ---- Looking around
  const card = new Card((open) => {
    $('open-card').setAttribute('aria-expanded', String(open));
    if (open) { book.toggle(false); talk.toggle(false); }
  });
  const book = new Book(() => { card.toggle(false); talk.toggle(false); });
  const talk = new AskPanel(() => live.sim?.state ?? null, (open) => { if (open) { card.toggle(false); book.toggle(false); sound.toggle(false); } }, () => live.coming, () => live.hurry());
  const homecoming = new Return(book);
  $('open-card').addEventListener('click', () => card.toggle());
  const sound = new SoundPanel(() => live.now, () => { card.toggle(false); book.toggle(false); talk.toggle(false); });
  const bubble = new Bubble();
  const theirs = VILLAGERS.map(() => neighbourBubble());
  const under = neighbourBubble('under');
  const label = new Label();
  const follow = $<HTMLButtonElement>('follow');
  const camera = new Camera(world, app.canvas, () => { follow.disabled = camera.following; }, (p) => {
    const s = live.sim?.state;
    if (!s || sheet.visible) return;
    const b = s.body;
    // Small, so it goes first: he may be standing right over it.
    for (const l of s.growth.doings.lying) {
      const at = lies(l);
      if (l.kind !== 'note' || Math.abs(p.x - at.x) > 26 || p.y < at.y - 32 || p.y > at.y + 18) continue;
      const n = s.growth.notes.find((x) => x.hours === l.since && x.spot === l.spot);
      if (n) return label.read(n, at, s);
    }
    if (Math.abs(p.x - b.x) < 42 && p.y > b.y - 82 && p.y < b.y + 16) return card.toggle(true);
    const c = s.growth.creations.find((o) => Math.abs(p.x - o.x) < 55 && p.y > o.y - 115 && p.y < o.y + 14);
    const tin = town.robot.spot;
    if (s.growth.robot.name && Math.abs(p.x - tin.x) < 24 && p.y > tin.y - 58 && p.y < tin.y + 10) { card.toggle(true); card.update(s); ($('robot-part').parentElement as HTMLDetailsElement).open = true; $('robot-part').scrollIntoView(); }
    else if (c) label.show(c, s);
    else if (s.growth.programs.length && Math.abs(p.x - CHALK.x) < 66 && Math.abs(p.y - CHALK.y) < 40) { card.toggle(true); card.update(s); $('programs-part').scrollIntoView(); }
    // The front of a building opens, to see in. He takes no notice.
    else { const at = PLACES.find((o) => ['house', 'library', 'cafe'].includes(o.id) && Math.abs(p.x - o.x) < 108 && p.y > o.y - 130 && p.y < o.y); if (at && !(b.inside && placeOf(b.inside) === at.id)) town.peek(at.id, s.growth.museum.since !== null); }
  });
  follow.disabled = true;
  follow.addEventListener('click', () => camera.follow());
  $('in').addEventListener('click', () => camera.zoomBy(1.4));
  $('out').addEventListener('click', () => camera.zoomBy(1 / 1.4));

  // ---- Character sheet
  const sheet = new CharacterSheet(app, $('cells'), () => {});
  app.stage.addChild(sheet.root);
  $('left').addEventListener('click', () => sheet.turn(Math.PI / 4));
  $('right').addEventListener('click', () => sheet.turn(-Math.PI / 4));
  const show = (character: boolean): void => {
    for (const id of ['town-tools', 'status', 'thought']) $(id).hidden = character;
    for (const id of ['sheet-tools', 'moods']) $(id).hidden = !character;
    if (character) { card.toggle(false); book.toggle(false); sound.toggle(false); talk.toggle(false); }
    pressed($('view-town'), !character);
    pressed($('view-sheet'), character);
    screen.visible = !character;
    sheet.visible = character;
  };
  $('view-town').addEventListener('click', () => show(false));
  $('view-sheet').addEventListener('click', () => show(true));
  for (const mood of MOODS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = mood[0]!.toUpperCase() + mood.slice(1);
    pressed(b, mood === 'content');
    b.addEventListener('click', () => {
      sheet.mood = mood;
      for (const other of $('moods').children) pressed(other, other === b);
    });
    $('moods').append(b);
  }

  // ---- Watching. There is one Biscuit, and this page can only look.
  const SEEN = 'mossbell.seen';
  let greeted = false;
  const greet = (): void => {
    greeted = true;
    const s = live.sim!.state;
    // What happened since this device last looked in.
    const seen = ((): { hours: number; at: number } | null => {
      try { return JSON.parse(localStorage.getItem(SEEN) ?? 'null') as { hours: number; at: number } | null; } catch { return null; }
    })();
    if (!seen || s.hours < seen.hours || Date.now() - seen.at < CONFIG.time.recapAfterMinutes * 60_000) return;
    book.update(s);
    homecoming.show(recapFrom(s, seen.hours), duration((Date.now() - seen.at) / 1000), doingNow(s), Math.floor(seen.hours / 24) + 1);
  };
  const noteSeen = (): void => {
    if (!greeted) return;
    try { localStorage.setItem(SEEN, JSON.stringify({ hours: live.sim!.state.hours, at: Date.now() })); } catch { /* no recap next time */ }
  };
  setInterval(() => { if (!document.hidden) noteSeen(); }, 10_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) noteSeen(); });

  /** Where he was drawn, less where he should be. Fades away, so that a correction never shows as a jump. */
  const drift = { x: 0, y: 0 };
  let drawn: { x: number; y: number } | null = null;
  live.onArrive = () => {
    if (homecoming.isWaiting) homecoming.done();
    const { body } = live.sim!.state;
    last = { x: body.x, y: body.y };
    if (drawn && Math.hypot(drawn.x - body.x, drawn.y - body.y) < 160) { drift.x = drawn.x - body.x; drift.y = drawn.y - body.y; }
    else { drift.x = drift.y = 0; camera.jump(); }
    if (!greeted) greet();
    offerMove(live);
  };
  homecoming.waiting('Looking for Biscuit…');
  live.start();

  let time = 0;
  let last = { x: 0, y: 0 };
  let resizeKey = '';
  let lift = 0;
  const text = (id: string, value: string): void => { const el = $(id); if (el.textContent !== value) el.textContent = value; };

  app.ticker.add((ticker) => {
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    time += dt;
    const here = live.run(() => { const { x, y } = live.sim!.state.body; last = { x, y }; });
    if (!live.sim && live.missing) homecoming.waiting('Biscuit hasn’t moved in yet');
    const real = !live.stopped;
    if (sheet.visible) {
      const key = `${app.screen.width}x${app.screen.height}x${$('bar').offsetHeight}`;
      if (key !== resizeKey) { resizeKey = key; sheet.layout(); }
      sheet.update(dt);
      return;
    }
    // Coming back to a page that was asleep, there is some living to catch up on first.
    if (!live.sim || !here) return;
    const s = live.sim.state;
    const b = s.body;
    const hour = hourOf(s.hours);
    const k = live.part;
    const fade = Math.exp(-dt * 5);
    drift.x *= fade;
    drift.y *= fade;
    const x = last.x + (b.x - last.x) * k + drift.x;
    const y = last.y + (b.y - last.y) * k + drift.y;
    drawn = { x, y };
    const alive = real ? dt : 0;
    const on = s.doing?.id === 'use' && s.doing.stage === 'perform' && (b.pose === 'sit' || b.pose === 'cheer') ? creation(s, s.doing.thing) : null;
    lift += ((on ? perch(on.design.parts) : 0) - lift) * (1 - Math.exp(-dt * 8));
    biscuit.root.position.set(x, y - lift);
    // Indoors he stands inside the building's outline, so lift him in front of it.
    biscuit.root.zIndex = b.inside ? place(placeOf(b.inside)).y + 0.5 : y;
    biscuit.update(alive, b.pose, b.mood, b.heading, b.travelled);
    s.neighbours.forEach((n, i) => neighbours[i]!.update(alive, n, time, entranced(s, n.id) ? 'entranced' : s.calling?.back.includes(n.id) ? 'back' : null));
    camera.nudge = card.open || talk.open ? (innerWidth > 700 ? { x: 165, y: 0 } : { x: 0, y: innerHeight * 0.2 }) : { x: 0, y: 0 };
    camera.update(dt, { x, y });
    air.update(alive, time, s.weather.kind, hour, camera.view, s.butterfly, b, seasonOf(s));
    town.update(app, alive, time, hour, air.tint, b.inside, b.pose === 'sleep', { x, y }, s);
    film?.update(app, time, hour, s.weather.kind, seasonOf(s) === 'winter', camera.view, camera.zoom, { x, y, inside: !!b.inside }, [{ ...town.robot.spot, hidden: s.growth.robot.mended === null, size: 0.6 }, ...s.neighbours.map((n) => ({ x: n.x, y: n.y, hidden: !!(n.home || n.down) }))]);
    bubble.update(dt, s.thought, world.x + x * camera.zoom, world.y + (y - lift - (b.pose === 'sleep' ? 44 : 74)) * camera.zoom - 14);
    s.neighbours.forEach((n, i) => {
      // Nothing from anyone indoors and out of sight, or from someone who has died.
      const sy = world.y + (n.y - 74) * camera.zoom - 8;
      const thought = n.home || n.down || sy > innerHeight - 100 ? null : s.folk?.[n.id]?.thought ?? null;
      theirs[i]!.update(dt, thought, world.x + n.x * camera.zoom, sy);
    });
    const voice = speaking(s);
    under.update(dt, voice ? { text: voice, n: Math.round(s.calling!.voice!.at * 1000) } : null, world.x + WELL.x * camera.zoom, world.y + (WELL.y - 76) * camera.zoom);
    Bubble.arrange([bubble, under, ...theirs]);
    card.update(s);
    talk.update(s);
    label.update(dt, world, camera.zoom);
    sound.update(s, alive, camera.view, camera.zoom);
    book.update(s);
    text('clock', `Day ${dayOf(s.hours)}, ${formatHour(hour)}, ${WEATHER[s.weather.kind]}`);
    text('status', real ? `Biscuit is ${doingNow(s)}` : 'Mossbell has stopped for now. It starts again when his keeper is back');
  });

  // For screenshots and debugging from the console while developing.
  if (import.meta.env.DEV) Object.assign(window, { mossbell: { live, camera, sheet } });
}

void start();

// Installed on a phone, he should open without a connection too.
if (import.meta.env.MODE === 'production' && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* works online only */ }); });
}
