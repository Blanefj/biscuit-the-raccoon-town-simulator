// Lets Pixi run on hosts whose security policy forbids building functions from strings.
import 'pixi.js/unsafe-eval';
import { Application, Container } from 'pixi.js';
import '@fontsource-variable/grandstander';
import '@fontsource/gochi-hand/latin-400.css';
import './style.css';
import { CONFIG } from './config';
import { Air } from './render/air';
import { BiscuitView } from './render/biscuit';
import { Camera } from './render/camera';
import { TownView } from './render/town';
import { VillagerView } from './render/villager';
import { forget, load, store } from './save';
import { Away, AWAY_CAP_SECONDS } from './sim/away';
import { dayOf, formatHour, hourOf, STEP } from './sim/clock';
import { MOODS } from './sim/poses';
import { Simulation } from './sim/simulation';
import { place } from './sim/town';
import { Book, duration, Return } from './ui/book';
import { CharacterSheet } from './ui/sheet';
import { Bubble, Card, doingNow } from './ui/watch';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const pressed = (el: Element, on: boolean): void => el.setAttribute('aria-pressed', String(on));
const WEATHER = { sun: 'clear', cloud: 'cloudy', rain: 'rain', fog: 'fog' } as const;

async function start(): Promise<void> {
  const app = new Application();
  await app.init({
    resizeTo: window, antialias: true, autoDensity: true, background: 0xa3b86c,
    resolution: Math.min(2, window.devicePixelRatio || 1), preference: 'webgl',
  });
  $('stage').append(app.canvas);

  const saved = load();
  let sim = new Simulation(saved?.state);
  const town = new TownView();
  const air = new Air(town.glowTexture);
  const biscuit = new BiscuitView();
  const neighbours = sim.state.neighbours.map((n) => new VillagerView(n.id));
  town.objects.addChild(biscuit.root, ...neighbours.map((n) => n.root));
  const world = new Container();
  world.addChild(town.root, air.root);
  app.stage.addChild(world);

  // ---- Looking around
  const card = new Card((open) => {
    $('open-card').setAttribute('aria-expanded', String(open));
    if (open) book.toggle(false);
  });
  const book = new Book(() => card.toggle(false));
  const homecoming = new Return(book);
  $('open-card').addEventListener('click', () => card.toggle());
  const bubble = new Bubble();
  const follow = $<HTMLButtonElement>('follow');
  const camera = new Camera(world, app.canvas, () => { follow.disabled = camera.following; }, (p) => {
    const b = sim.state.body;
    if (!sheet.visible && Math.abs(p.x - b.x) < 42 && p.y > b.y - 82 && p.y < b.y + 16) card.toggle(true);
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
    if (character) { card.toggle(false); book.toggle(false); }
    pressed($('view-town'), !character);
    pressed($('view-sheet'), character);
    world.visible = !character;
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

  // ---- Time
  let speed: number = CONFIG.time.speeds[0];
  let paused = false;
  $('pause').addEventListener('click', () => {
    paused = !paused;
    pressed($('pause'), paused);
    $('pause').ariaLabel = paused ? 'Resume' : 'Pause';
  });
  for (const s of CONFIG.time.speeds) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${s}x`;
    pressed(b, s === speed);
    b.addEventListener('click', () => {
      speed = s;
      for (const other of $('speeds').children) pressed(other, other === b);
    });
    $('speeds').append(b);
  }
  // Starting over takes two presses: the first only asks.
  const restart = $('restart');
  let armed = 0;
  restart.addEventListener('click', () => {
    if (!armed) {
      restart.textContent = 'Erase his life?';
      armed = window.setTimeout(() => { armed = 0; restart.textContent = 'Start over'; }, 3500);
      return;
    }
    clearTimeout(armed);
    armed = 0;
    restart.textContent = 'Start over';
    forget();
    book.forget();
    sim = new Simulation(undefined, Math.floor(Math.random() * 2 ** 31));
    last = { x: sim.state.body.x, y: sim.state.body.y };
    camera.follow();
  });

  // ---- Life goes on while you're away
  /** The wall-clock moment the simulation has lived up to. Saves carry it, so no absence is ever lost. */
  let livedTo = saved?.at ?? Date.now();
  let away: { run: Away; seconds: number; to: number; began: number; newest: number } | null = null;
  const keep = (): void => { if (!away) store(sim.save(), livedTo); };
  setInterval(keep, 5000);
  addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });

  /** Spend a little of each frame catching up. Returns true while there is more to do. */
  const catchUp = (): boolean => {
    const now = Date.now();
    if (!away) {
      const seconds = (now - livedTo) / 1000;
      if (seconds < 3) return false;
      away = { run: new Away(sim, seconds), seconds, to: now, began: performance.now(), newest: sim.state.diary.at(-1)?.day ?? 0 };
    }
    const until = performance.now() + 22;
    let done = false;
    while (!done && performance.now() < until) done = away.run.slice();
    if (!done) {
      if (performance.now() - away.began > 250) {
        homecoming.progress(away.run.progress);
        // The notice covers the town completely, so don't spend time drawing it.
        app.stage.visible = false;
      }
      return true;
    }
    app.stage.visible = true;
    const { run, seconds, to, newest } = away;
    away = null;
    livedTo = to;
    owed = 0;
    last = { x: sim.state.body.x, y: sim.state.body.y };
    camera.jump();
    keep();
    book.update(sim.state);
    if (seconds >= CONFIG.time.recapAfterMinutes * 60) {
      card.toggle(false);
      book.toggle(false);
      homecoming.show(run.recap(), duration(seconds), doingNow(sim.state), newest + 1, seconds > AWAY_CAP_SECONDS);
    } else homecoming.done();
    return false;
  };

  let owed = 0;
  let time = 0;
  let last = { x: sim.state.body.x, y: sim.state.body.y };
  let resizeKey = '';
  const text = (id: string, value: string): void => { const el = $(id); if (el.textContent !== value) el.textContent = value; };

  app.ticker.add((ticker) => {
    // Any real gap, whether a closed page, a hidden tab or a sleeping laptop, is lived through first.
    if (!paused && catchUp()) return;
    livedTo = Date.now();
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    time += dt;
    if (!paused) owed += dt * speed;
    while (owed >= STEP) {
      last = { x: sim.state.body.x, y: sim.state.body.y };
      sim.step();
      owed -= STEP;
    }
    if (sheet.visible) {
      const key = `${app.screen.width}x${app.screen.height}x${$('bar').offsetHeight}`;
      if (key !== resizeKey) { resizeKey = key; sheet.layout(); }
      sheet.update(dt);
      return;
    }
    const s = sim.state;
    const b = s.body;
    const hour = hourOf(s.hours);
    const k = owed / STEP;
    const x = last.x + (b.x - last.x) * k;
    const y = last.y + (b.y - last.y) * k;
    const live = paused ? 0 : dt;
    biscuit.root.position.set(x, y);
    // Indoors he stands inside the building's outline, so lift him in front of it.
    biscuit.root.zIndex = b.inside ? place(b.inside).y + 0.5 : y;
    biscuit.update(live * Math.min(speed, 2), b.pose, b.mood, b.heading, b.travelled);
    s.neighbours.forEach((n, i) => neighbours[i]!.update(live, n, time));
    camera.nudge = card.open ? (innerWidth > 700 ? { x: 165, y: 0 } : { x: 0, y: innerHeight * 0.2 }) : { x: 0, y: 0 };
    camera.update(dt, { x, y });
    air.update(live, time, s.weather.kind, hour, camera.view, s.butterfly, b);
    town.update(app, live, time, hour, air.tint, b.inside, b.pose === 'sleep', { x, y });
    bubble.update(dt, s, world.x + x * camera.zoom, world.y + (y - (b.pose === 'sleep' ? 44 : 74)) * camera.zoom - 14);
    card.update(s);
    book.update(s);
    text('clock', `Day ${dayOf(s.hours)}, ${formatHour(hour)}, ${WEATHER[s.weather.kind]}`);
    text('status', `Biscuit is ${doingNow(s)}`);
  });

  // For screenshots and debugging from the console while developing.
  if (import.meta.env.DEV) Object.assign(window, { mossbell: { get sim() { return sim; }, leave: (s: number) => { livedTo -= s * 1000; }, camera, sheet } });
}

void start();

// Installed on a phone, he should open without a connection too. The single-file build has no worker to register.
if (import.meta.env.MODE === 'production' && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* works online only */ }); });
}
