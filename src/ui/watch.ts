import { bookOf, SITTINGS } from '../sim/books';
import { planText, TRIED, tryText } from '../sim/calling';
import { lately, riftWith } from '../sim/heart';
import { front } from '../sim/story';
import { musingNow } from '../sim/will';
import { settle, type Box, type Side } from './bubbles';
import { stageOf } from '../sim/loss';
import { activity } from '../sim/activities';
import { actOf, begun, SKILLS, type Creation, type Fact } from '../sim/growth';
import { foodName } from '../sim/mind';
import { recipeText } from '../sim/dairy';
import { kiteText, wentText } from '../sim/kite';
import { styleText, treeText } from '../sim/bonsai';
import { answerTo, riddleText } from '../sim/riddles';
import { alive, thingOf } from '../sim/things';
import { Shelf } from './shelf';
import { calls, onToday } from '../sim/fair';
import { keepsakes, keepsakeText, roomText, SLOTS } from '../sim/home';
import { asleep, botDoing, tapeText } from '../sim/robot';
import { partText, type Part } from '../sim/bot';
import { jarText, loafText } from '../sim/sourdough';
import { called } from '../sim/friend';
import { CAME as ROOTED, tieText, TIES } from '../sim/roots';
import { hatText, LEFT, TURNED } from '../sim/hat';
import { CAME, wheelText } from '../sim/pastry';
import { onTrial, ruleSource, ruleText } from '../sim/rules';
import { aimName, itemName, placeName, stepText } from '../sim/aims';
import { foundText, questionText, rightSoFar, tallyOf, times } from '../sim/notebook';
import { hunchText } from '../sim/nights';
import { lyingNote, wordsOf, type Note } from '../sim/notes';
import { listing, type Program } from '../sim/code';
import { sureness } from '../sim/self';
import { NEEDS, type FoodId, type Need, type SimState } from '../sim/state';
import { place, type PlaceId } from '../sim/town';
import { villager, townsfolk } from '../sim/villagers';

const NEED_LABEL: Record<Need, string> = { hunger: 'Fed', energy: 'Rested', fun: 'Amused', social: 'Company', comfort: 'Cosy', curiosity: 'Curiosity' };
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** What he's up to, as a phrase that follows "Biscuit is". */
export function doingNow(s: SimState): string {
  const d = s.doing;
  if (!d) return 'between things';
  const act = d.id === 'shelter' ? activity(d.id) : actOf(s, d.id, d.thing);
  const label = d.who && d.id === 'chat' ? `chatting with ${villager(d.who).name}` : act.label;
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

const heat = (v: number): string => (v > 0.75 ? 'Can’t stop thinking about it' : v > 0.4 ? 'Very interested' : v > 0.2 ? 'Interested' : 'Losing interest');
const used = (c: Creation): string => (c.uses === 0 ? 'Not used yet.' : `Used ${c.uses === 1 ? 'once' : c.uses === 2 ? 'twice' : `${c.uses} times`}.`);
const state = (c: Creation): string => (c.wear > 0.75 ? 'Falling apart.' : c.wear > 0.45 ? 'Needs mending.' : c.quality < 0.4 ? 'Wobbly.' : 'In good shape.');
/** What he found out, with the page it came from. Only ever shown as text, and the link opens on its own. */
function fact(f: Fact): HTMLLIElement {
  const li = item(f.text, '');
  if (/^https:\/\//.test(f.url)) {
    const a = document.createElement('a');
    a.href = f.url;
    a.rel = 'noopener noreferrer nofollow';
    a.target = '_blank';
    a.textContent = f.title;
    li.lastElementChild!.replaceChildren('From ', a);
  }
  return li;
}

/** One of his programs, with the code he really wrote. */
const unfolded = new Set<number>();
function program(p: Program): HTMLLIElement {
  const li = item(p.name, `${p.says}${p.version > 1 ? ` Version ${p.version}.` : ''}${p.bug ? ' There’s a mistake in it, and he’s still looking for it.' : ''}`);
  const d = document.createElement('details');
  const head = document.createElement('summary');
  head.textContent = 'Read the program';
  const pre = document.createElement('pre');
  listing(p).forEach((row, i) => { const line = document.createElement('span'); line.textContent = `${row}\n`; if (p.bug?.at === i) line.className = 'odd'; pre.append(line); });
  d.append(head, pre);
  // The card is drawn afresh whenever something changes, and that shouldn't fold away what someone is reading.
  d.open = unfolded.has(p.id);
  d.addEventListener('toggle', () => { if (d.isConnected) { if (d.open) unfolded.add(p.id); else unfolded.delete(p.id); } });
  li.append(d);
  return li;
}

const noteWhere = (s: SimState, n: Note): string => `${n.to ? `To ${villager(n.to).name}, ` : n.friend ? 'For his friend outside, ' : 'Left '}${placeName(n.spot)}. ${when(s, n.hours)}.${lyingNote(s, n) ? ' It’s still there.' : ''}`;

/** A label for something in the town, when you tap it. */
/** One part of what his robot does, in the words he wrote for it. */
const WHEN: Record<string, string> = { always: 'Most of the time', wound: 'When it’s wound up', petted: 'When he pats it', bumped: 'When it bumps into something', morning: 'In the morning', evening: 'In the evening', rain: 'When it rains', 'running down': 'When it’s running down', asked: 'When another part asks for it' };
const opened = new Set<string>();
function robotPart(p: Part): HTMLLIElement {
  const li = item(`${cap(p.name)}: ${p.does}`, `${WHEN[p.when] ?? `When it sees ${p.when === 'sees anyone' ? 'anybody' : cap(p.when.slice(5))}`}.`);
  const d = document.createElement('details');
  const head = document.createElement('summary');
  head.textContent = 'Read what he wrote';
  const pre = document.createElement('pre');
  pre.textContent = partText(p).join('\n');
  d.append(head, pre);
  d.open = opened.has(p.name);
  d.addEventListener('toggle', () => { if (d.isConnected) { if (d.open) opened.add(p.name); else opened.delete(p.name); } });
  li.append(d);
  return li;
}
export class Label {
  private el = $('note');
  private at: { x: number; y: number } | null = null;
  private left = 0;
  show(c: Creation, s: SimState): void {
    this.at = c;
    this.left = 7;
    this.el.hidden = false;
    const fans = c.fans.map((id) => villager(id).name);
    this.el.children[0]!.textContent = c.design.name;
    this.el.children[1]!.textContent = c.design.purpose;
    this.el.children[2]!.textContent = `${when(s, c.made)}. ${used(c)} ${state(c)}${fans.length ? ` ${fans.join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${fans.length === 1 ? 'likes' : 'like'} it too.` : ''}`;
  }
  /** A note of his, and what it says. */
  read(n: Note, at: { x: number; y: number }, s: SimState): void {
    this.at = at;
    this.left = 14;
    this.el.hidden = false;
    this.el.children[0]!.textContent = n.to ? `A note for ${villager(n.to).name}` : 'A note from Biscuit';
    this.el.children[1]!.textContent = wordsOf(n);
    this.el.children[2]!.textContent = `He left it ${when(s, n.hours).toLowerCase()}.`;
  }
  update(dt: number, world: { x: number; y: number }, zoom: number): void {
    if (!this.at) return;
    this.left -= dt;
    if (this.left <= 0) { this.at = null; this.el.hidden = true; return; }
    const half = this.el.offsetWidth / 2 + 8;
    const x = Math.max(half, Math.min(innerWidth - half, world.x + this.at.x * zoom));
    this.el.style.translate = `calc(${x}px - 50%) calc(${Math.max(140, world.y + (this.at.y + 12) * zoom)}px)`;
  }
}

/** The card that opens when you click him. */
export class Card {
  private el = $('card');
  private readonly museum = new Shelf();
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
    const on = onToday(s);
    $('card-today').hidden = !on;
    if (on) $('card-today').textContent = `Today in Mossbell: ${calls(on)}.`;
    const now = doingNow(s);
    const key = `${s.calling?.facts.at(-1)?.hours}.${s.calling?.kept}|${now}|${s.body.mood}|${lately(s)}|${townsfolk(s).map((v) => `${bond(s.friends[v.id])}${!!riftWith(s, v.id)}`).join()}|${s.doing?.reason}|${s.memories.length}|${s.growth.will.made}|${front(s).map((m) => `${m.key}${m.said.at(-1)?.hours}${m.told.length}`).join()}|${Math.floor(s.hours / 24)}|${s.growth.rev}|${s.growth.roots.made}.${Math.round(s.growth.roots.reach * 50)}.${s.growth.roots.over}.${s.growth.roots.girth >= 1}.${s.growth.roots.naps}.${s.growth.roots.told.length}|${s.growth.friend.post.map((p) => `${p.found}${p.times}`).join()}.${s.growth.friend.says.length}.${s.growth.friend.picture}.${s.growth.friend.ask}|${s.growth.notes.map((n) => `${!!n.told}${!!n.reply}${lyingNote(s, n)}`).join()}|${s.growth.book.asking?.id}.${s.growth.book.asking?.trials.length}.${s.growth.book.found.length}.${s.growth.book.last}|${s.growth.nights.hunch?.at}.${s.growth.nights.past.length}|${s.growth.keeps.last}|${s.growth.code.rev}|${s.growth.dairy.count}.${s.growth.dairy.tries.length}.${!!s.growth.dairy.batch}|${s.growth.code.rules.map((r) => r.tries).join()}|${s.growth.doings.aim?.id}.${s.growth.doings.aim?.at}.${s.growth.doings.aim?.steps.length}.${s.growth.doings.bag.join()}.${s.growth.doings.known.length}|${s.growth.programs.map((p) => `${p.id}.${p.version}.${p.touched}`).join()}|${s.growth.self.map((b) => b.text + sureness(b)).join()}|${s.growth.pastimes.map((p) => `${p.id}.${p.times}`).join()}|${s.growth.interests.map((i) => `${i.name}${i.facts.length}${heat(i.heat)}`).join()}|${townsfolk(s).map((v) => bond(s.friends[v.id])).join()}`;
    if (key === this.key) return;
    this.key = key;
    $('card-now').textContent = `${cap(now)}.`;
    $('card-mood').textContent = `${cap(s.body.mood)}${lately(s) ? `, and ${lately(s)}` : ''}`;
    $('card-why').textContent = s.doing?.reason ?? '';
    const musing = musingNow(s);
    $('musing').textContent = musing ? `“${musing}”` : '';
    const tempted = s.doing?.tempted ?? [];
    $('card-tempted').textContent = tempted.length ? `He also considered ${tempted.join(' and ')}.` : '';
    const died = (id: string): boolean => s.lost?.who === id && stageOf(s.lost, 'biscuit') === 4;
    const missing = (id: string): boolean => !!s.calling?.taken.some((t) => t.who === id && t.known);
    $('friends').replaceChildren(...townsfolk(s).map((v) => item(`${v.name}, ${v.job}`, died(v.id) ? 'Died. He still thinks of him.' : missing(v.id) ? (s.calling!.drowned === null ? 'Missing' : 'Gone for good') : `${bond(s.friends[v.id])}${riftWith(s, v.id) ? ', but it’s awkward just now' : ''}`)));

    const top = <K extends string>(love: Partial<Record<K, number>>): K | null => {
      const best = (Object.entries(love) as [K, number][]).sort((a, b) => b[1] - a[1])[0];
      return best && best[1] > 0.14 ? best[0] : null;
    };
    const spot = top<PlaceId>(s.placeLove);
    const food = top<FoodId>(s.foodLove);
    $('favourites').replaceChildren(item('Place', spot ? place(spot).name : 'Still deciding'), item('Food', food ? cap(foodName(food)) : 'Still tasting'));
    const g = s.growth;
    const keen = [...g.interests].sort((a, b) => b.heat - a.heat);
    $('interests').replaceChildren(...(keen.length ? keen.map((i) => item(cap(i.name), heat(i.heat))) : [item('Nothing in particular yet', '')]));
    $('facts').replaceChildren(...keen.flatMap((i) => i.facts.slice(-1)).slice(0, 3).map(fact));
    $('self').replaceChildren(...(g.self.length ? [...g.self].sort((a, b) => b.since - a.since).map((b) => item(b.text, sureness(b))) : [item('He hasn’t wondered yet', '')]));
    const { aim, bag, known } = g.doings;
    $('aim-part').hidden = !aim;
    if (aim) {
      const waiting = s.hours < aim.touched + (aim.steps[aim.at]?.wait ?? 0);
      $('aim').replaceChildren(item(cap(aimName(aim)), `${aim.why}${bag.length ? ` He’s carrying ${bag.map(itemName).join(', ').replace(/, (?=[^,]*$)/, ' and ')}.` : ''}`));
      $('aim-steps').replaceChildren(...aim.steps.slice(0, aim.at + 1).map((t, i) => {
        const li = document.createElement('li');
        li.textContent = `${cap(stepText(t))}${i === aim.at && waiting ? ', but not yet' : ''}`;
        li.className = i < aim.at ? 'done' : 'now';
        return li;
      }), ...(aim.at + 1 < aim.steps.length ? [Object.assign(document.createElement('li'), { textContent: 'And then he’ll see' })] : []));
    }
    const { book } = g;
    const q = book.asking;
    $('book-part').hidden = !q && !book.found.length;
    const { pro, con } = q ? tallyOf(q) : { pro: 0, con: 0 };
    $('wondering').replaceChildren(...(q ? [item(`Wondering: ${questionText(q.matter)}?`, `He thinks ${q.yes ? 'yes' : 'no'}.${q.trials.length ? ` Seen: ${pro} for, ${con} against.` : ' He hasn’t tested it yet.'}${q.why ? ` “${q.why}”` : ''}`)] : []));
    $('found').replaceChildren(...[...book.found].reverse().slice(0, 4).map((f) => item(foundText(f), `${when(s, f.hours)}. ${f.yes === null ? `He looked ${times(f.times)}` : `He’d guessed ${f.yes === f.guess ? 'right' : 'wrong'}`}.`)));
    const score = rightSoFar(book);
    $('book-score').textContent = score.of > 1 ? `Guessed right so far: ${score.right} of ${score.of}.` : '';
    const deep = s.calling;
    const page = deep?.pages[0]?.found;
    $('calling-fold').hidden = !deep || !(page || deep.facts.length);
    if (deep) $('calling').replaceChildren(
      ...(deep.solved !== null ? [item(`To keep it asleep, he has to ${planText(deep.rite)}.`, `Every night, as Fergus did. Nights kept: ${deep.kept}. Missed: ${deep.missed}.`)] : deep.drowned !== null ? [item('It came up, and stayed up', when(s, deep.drowned))] : page ? [item('Fergus did something at the well every night. If he missed one, it knew.', 'Biscuit is trying to work out what.')] : []),
      ...(deep.solved === null ? [...deep.clues].reverse().map((k) => item(k.from === 'Fergus’s logbook' ? `“${k.text}”` : k.text, k.from === 'Fergus’s logbook' ? cap(k.from) : `Asked ${k.from}`)) : []),
      ...(deep.lure.caught ? [item('The voice isn’t Fergus', '')] : []),
      ...(deep.solved === null ? [...deep.tries].reverse().map((t) => item(tryText(t).replace(/^./, (x) => `Tried ${x.toLowerCase()}`), `${when(s, t.hours)}. ${TRIED[t.went]}.`)) : []),
      ...[...deep.facts].reverse().slice(0, 3).map((f) => item(f.text, when(s, f.hours))),
    );
    const { hunch, past: dreamt } = g.nights;
    $('dream-part').hidden = !hunch && !dreamt.length && !g.murks.past.length;
    $('dreamt').replaceChildren(
      ...g.murks.past.slice(-3).reverse().map((d) => item(`“${d.said}”`, when(s, d.at))),
      ...(hunch ? [item(`Hunch: ${hunchText(hunch)}.`, `He dreamed ${hunch.of.toLocaleString('en')} ways that cheese might work, and this did best in more of them than anything else. He hasn’t tasted it yet.`)] : []),
      ...[...dreamt].reverse().slice(0, 4).map((h) => item(`He dreamed of ${hunchText(h)}.`, `${when(s, h.at)}. ${h.right ? 'It was right' : 'It was no better than his best'}: it came out as ${h.got}.`)),
    );
    const { friend: f } = g;
    const [unread, read] = [f.post.find((p) => p.read === null), f.post.filter((p) => p.read !== null)];
    $('friend-part').hidden = !unread?.found && !read.length;
    $('friend-title').textContent = f.name ? `His friend outside, ${called(s)}` : 'His friend outside';
    $('friend').replaceChildren(
      ...(unread?.found ? [item('There’s a letter on his step', 'He hasn’t opened it yet')] : []),
      ...(f.picture ? [item(`“${f.picture}”`, `How he pictures them.${f.before.length ? ` He used to say: “${f.before.at(-1)!.text}”` : ''}`)] : []),
      ...(f.ask ? [item(`“${f.ask}”`, 'He wants to ask')] : []),
      ...(read.length ? [item(f.says.slice(0, 3).map((x) => `“${x}”`).join(' ') || 'They wrote him a letter', `What they told him. He last read ${read.length > 1 ? 'one of their letters' : 'their letter'} ${when(s, Math.max(...read.map((p) => p.last))).toLowerCase()}`)] : []));
    $('notes-part').hidden = g.notes.length === 0;
    $('notes').replaceChildren(...[...g.notes].reverse().slice(0, 8).map((n) => item(`“${wordsOf(n)}”`, `${noteWhere(s, n)}${n.reply ? ` ${villager(n.to!).name} wrote back: “${n.reply}”` : ''}`)));
    const matters = front(s).filter((m) => m.said.length);
    $('story-part').hidden = matters.length === 0;
    $('story').replaceChildren(...matters.map((m) => item(m.said.at(-1)!.text, `About ${m.about}.${m.told.length ? ` He’s told ${m.told.map((id) => villager(id).name).join(' and ')}.` : ''}`)));
    const talk = g.talks.past.at(-1);
    $('talk-part').hidden = !talk;
    if (talk) {
      $('talk-title').textContent = `His last proper talk with ${villager(talk.who).name}`;
      $('talked').replaceChildren(...talk.lines.map((l) => item(`“${l.text}”`, l.by === 'biscuit' ? 'Biscuit' : villager(l.by).name)), item(talk.kept, `What he went away with, ${when(s, talk.hours).toLowerCase()}`));
    }
    const { shelf } = g;
    $('shelf-part').hidden = !shelf.book;
    if (shelf.book) {
      const b = bookOf(shelf.book);
      const part = shelf.at[b.id] ?? 0;
      $('shelf').replaceChildren(
        item(b.title, `${cap(b.of)}. ${part ? `Part ${part + 1} of ${SITTINGS} is next.` : 'Otto has it ready for him.'}`),
        ...shelf.past.slice(-2).reverse().map((p) => item(`“${p.made}”`, `On “${p.name}”, from ${p.book === 'tao' || p.book === 'camus' ? bookOf(p.book).title.replace(/^The/, 'the') : bookOf(p.book).title}. ${when(s, p.hours)}`)),
        ...[...shelf.wholes].reverse().slice(0, 10).map((x) => item(`${bookOf(x.book).title}: “${x.text}”`, `Read to the end${x.times > 1 ? ` ${times(x.times)}` : ''}`)));
    }
    $('keeps-part').hidden = g.keeps.stories.length === 0;
    $('gist').textContent = g.keeps.gist;
    $('keeps').replaceChildren(...[...g.keeps.stories].sort((a, b) => b.weight - a.weight || b.day - a.day).map((k) => item(k.text, `Day ${k.day}`)));
    $('known-part').hidden = known.length === 0;
    $('known').replaceChildren(...[...known].reverse().slice(0, 5).map((k) => item(k.text, when(s, k.hours))));
    const { open: wish } = g.wishes;
    $('wish-part').hidden = !wish;
    if (wish) $('wish').replaceChildren(item(`“${wish.said}”`, when(s, wish.at)));
    const { up: asked, past: were, known: wise, stopped } = g.riddles;
    const stumped = asked?.guesses.filter((x) => x.until > s.hours).map((x) => villager(x.who).name) ?? [];
    const pride = [...were].reverse().find((x) => x.best === 'thought');
    $('riddles-part').hidden = !g.riddles.made;
    $('riddles').replaceChildren(
      ...(asked ? [item(asked.chalk < 0.3 ? 'The rain has washed it off.' : riddleText(asked), `On the slate by the bench since day ${Math.floor(asked.hours / 24) + 1}.${stumped.length && asked.chalk >= 0.3 ? ` ${stumped.join(' and ')} ${stumped.length > 1 ? 'are' : 'is'} still thinking.` : ''}`)] : []),
      ...(pride ? [item(riddleText(pride), `It was ${answerTo(pride)}. Somebody had to think about it.`)] : []),
      ...(stopped ? [item(`Somebody has had to stop and think ${times(stopped)}.`, '')] : []),
      ...wise.slice(-3).map((x) => item(`He’s found: ${x.text}`, '')),
    );
    const { tree, snips, known: grown } = g.bonsai;
    $('bonsai-part').hidden = !tree;
    $('bonsai').replaceChildren(
      ...(tree ? [item(`It’s ${treeText(tree)}.`, `By his front door since day ${Math.floor(tree.since / 24) + 1}. He wants it ${styleText(tree)}.${tree.water < 0.2 ? ' The soil is dry.' : tree.water > 1 ? ' It’s standing in water.' : ''}${snips ? ` Snipped ${times(snips)}.` : ''}`)] : []),
      ...grown.slice(-3).map((x) => item(`He’s found: ${x.text}`, '')),
    );
    this.museum.update(s);
    const room = roomText(s);
    const extras = g.home.own.length - room.length;
    $('home-fold').hidden = g.museum.since === null && extras === 0 && room.length < 4;
    $('home-line').textContent = `${room.length} of ${SLOTS.length} places filled${extras ? `, ${extras} under the bed` : ''}`;
    $('home').replaceChildren(...[...room].sort((a, b) => b.since - a.since).map((x) => item(`${cap(x.name)}, ${x.where}`, `“${x.says}”`)), ...keepsakes(s).map((id) => item(`On the shelf: ${keepsakeText(id)}`, '')));
    const { home: kept, given } = g.museum;
    $('given-part').hidden = !kept.length && !given.length;
    const named = (id: string): string => (alive(thingOf(id)) ? `his drawing of ${thingOf(id).name}` : thingOf(id).name);
    $('given').replaceChildren(
      ...kept.slice(-4).reverse().map((x) => item(`Kept ${named(x.id)}`, `“${x.words}”`)),
      ...given.slice(-4).reverse().map((x) => item(`Gave ${villager(x.who).name} ${named(x.id)}`, when(s, x.hours))));
    const bread = g.sourdough;
    const crumb = bread.loaves.at(-1);
    $('sourdough-part').hidden = !bread.jar;
    $('sourdough').replaceChildren(
      ...(bread.jar ? [item(`${bread.jar.name}, his starter, is ${jarText(bread.jar)}.`, `In a jar by his front door since day ${Math.floor(bread.jar.since / 24) + 1}.`)] : []),
      ...(bread.dough ? [item('Dough is rising', `He made it ${when(s, bread.dough.since).toLowerCase()}.`)] : []),
      ...(crumb ? [item(`Last time he got ${loafText(crumb)}.`, `${bread.baked === 1 ? 'His first loaf' : `${bread.baked} loaves so far`}${bread.share ? '. He’s saving it for somebody' : ''}.`)] : []),
      ...(bread.fed.length ? [item(`Shared a loaf with ${bread.fed.map((w) => villager(w).name).join(', ')}`, '')] : []),
      ...bread.known.slice(-3).map((x) => item(`He’s found: ${x.text}`, '')),
    );
    const root = g.roots;
    $('roots-part').hidden = !root.made;
    $('roots').replaceChildren(
      ...(root.slept !== null ? [item('Grown from a willow root, where the ferry used to cross.', `Finished since day ${Math.floor(root.slept / 24) + 1}. He has slept on it ${times(root.naps)}.`)]
        : root.over ? [item('It has reached the other side.', root.girth < 1 ? 'It isn’t strong enough to lie on yet.' : 'It’s strong enough to lie on now.')]
          : root.tied ? [item(`Tied on ${times(root.tied)} out of ${TIES}`, `${Math.round(root.reach * 100)}% of the way over the river.`)]
            : root.goes.slice(-1).map((x) => item(`Last go: ${ROOTED[x.q]}.`, cap(tieText(x.c))))),
      ...root.known.map((x) => item(`He’s found: ${x.text}`, '')),
      ...(root.told.length ? [item(`Talked to him about it: ${root.told.map((w) => villager(w).name).join(', ')}`, '')] : []),
    );
    const hat = g.hat;
    $('hat-part').hidden = !hat.made;
    $('hat').replaceChildren(
      ...(hat.up ? [item(cap(hatText(hat.up.c)), hat.fallen ? 'The wind has had it off its peg by the well.' : `On its peg by the well since day ${Math.floor(hat.up.since / 24) + 1}.`)]
        : hat.ready ? [item(cap(hatText(hat.ready)), 'Finished, and not hung up yet.')] : hat.goes.length ? [item(`Last time he got ${TURNED[hat.goes.at(-1)!.q]}.`, '')] : []),
      ...hat.beside.filter((x) => x.known).map((x) => item(`Beside it: ${LEFT[x.who]}`, 'Nobody has said who left it.')),
      ...(hat.told.length ? [item(`Talked to him about it: ${hat.told.map((w) => villager(w).name).join(', ')}`, '')] : []),
      ...hat.known.slice(-3).map((x) => item(`He’s found: ${x.text}`, '')),
    );
    const cuts = g.pastry;
    const tray = cuts.bakes.at(-1);
    $('pastry-part').hidden = !cuts.made;
    $('pastry').replaceChildren(
      ...(cuts.wheel ? [item(cap(wheelText(cuts.wheel.w)), !tray ? 'Not used yet.' : tray.burnt ? 'Last tray burnt.' : `Last time he got ${CAME[tray.q]}.`)] : []),
      ...(cuts.fed.length ? [item(`Had one: ${cuts.fed.map((w) => villager(w).name).join(', ')}`, '')] : []),
      ...cuts.known.slice(-3).map((x) => item(`He’s found: ${x.text}`, '')),
    );
    const k = g.kites;
    $('kite-part').hidden = !k.made;
    const flew = k.goes.at(-1);
    $('kite').replaceChildren(
      ...(k.kite ? [item(cap(kiteText(k.kite.r)), flew ? `Last time it ${wentText(flew.q)}.` : 'Not flown yet.')] : []),
      ...(k.oak ? [item(k.oak.down ? 'One is lying under the oak' : 'One is stuck in the oak', '')] : []),
      ...(k.left ? [item('He left one for Fergus', when(s, k.left.hours))] : []),
      ...k.known.slice(-4).map((x) => item(`He’s found: ${x.text}`, '')),
    );
    const { dairy } = g;
    $('dairy-part').hidden = !dairy.batch && !dairy.tries.length;
    $('dairy').replaceChildren(
      ...(dairy.batch ? [item(`Waiting: ${recipeText(dairy.batch.r)}`, '')] : []),
      ...dairy.tries.slice(-3).reverse().map((t) => item(`${t.got[0]!.toUpperCase()}${t.got.slice(1)} (${recipeText(t.r)})`, '')),
      ...dairy.known.slice(-3).map((k) => item(`He’s found: ${k}`, '')),
    );
    const { rules, changes } = g.code;
    $('rules-part').hidden = rules.length === 0;
    $('rules').replaceChildren(...rules.map((r) => item(ruleText(r), `${ruleSource(r)}. ${onTrial(r) ? `Testing it: obeyed ${r.obeyed} times, set aside ${r.ignored}` : r.worth > 0.015 ? 'His tests say it helps' : r.worth < 0 ? 'It failed its test' : 'His tests can’t tell'}`)),
      ...(changes.length ? [item(changes.at(-1)!.text, `Latest change, ${when(s, changes.at(-1)!.hours)}`)] : []));
    const made = [...g.creations].reverse();
    $('creations').replaceChildren(
      ...(g.project ? [item(g.project.design.name, begun(g.project) ? 'Still building it' : 'Not started yet')] : []),
      ...(made.length ? made.slice(0, 6).map((c) => item(c.design.name, `${used(c)} ${state(c)}`)) : g.project ? [] : [item('Nothing yet. He’s thinking.', '')]));
    $('pastimes').replaceChildren(...(g.pastimes.length ? [...g.pastimes].reverse().map((p) => item(p.name, `${cap(p.doing)}. ${p.times === 0 ? 'Not tried yet.' : `Done ${p.times === 1 ? 'once' : p.times === 2 ? 'twice' : `${p.times} times`}.`}`)) : [item('Nothing yet', '')]));
    const tin = g.robot;
    $('robot-part').hidden = !tin.found;
    $('robot-name').textContent = tin.name ? `${tin.name}, his robot` : 'A tin robot';
    $('robot').replaceChildren(
      ...(tin.name ? [item(tin.wants, `“${tin.why}”`)] : [item(tin.mended === null ? 'He found it outside his front door, broken. Nobody has said where it came from.' : 'It does what he writes on the roll of paper in its chest.', tin.mended === null ? `${tin.work ? 'He has made a start on mending it' : 'He wonders if he could mend it'}.` : 'He’s deciding what it’s for.')]),
      ...(tin.name ? [item(`It’s ${botDoing(s)}.`, tin.todo.length ? `Still to write: ${tin.todo.map((p) => p.name).join(', ')}.` : asleep(s) || !tin.works!.wound ? '' : `Wound up for about ${Math.max(1, Math.round(tin.works!.wound * 16))} more hour${Math.round(tin.works!.wound * 16) > 1 ? 's' : ''}.`)] : []),
      ...(tin.tape.length ? [item('What it has done since he last changed it', `${tin.tape.slice(-6).map((d) => cap(tapeText(d))).join('. ')}.`)] : []),
      ...(tin.name && tin.version && tin.says !== tin.why ? [item(`“${tin.says}”`, 'What he said about it last')] : []),
      ...tin.parts.map(robotPart),
      ...(tin.before.length ? [item(`Before that, it was for something else: ${tin.before.at(-1)!.wants}`, '')] : []));
    $('programs-part').hidden = g.programs.length === 0;
    $('programs').replaceChildren(...[...g.programs].sort((a, b) => b.touched - a.touched).map(program));
    const best = SKILLS.map((k) => ({ k, v: g.skills[k] })).sort((a, b) => b.v - a.v).slice(0, 3);
    $('skills').replaceChildren(...best.map(({ k, v }) => item(cap(k), v < 0.2 ? 'Beginner' : v < 0.45 ? 'Getting there' : v < 0.7 ? 'Good' : 'Very good')));
    const recent = s.memories.slice(-4).reverse();
    $('memories').replaceChildren(...(recent.length ? recent.map((m) => item(m.text, when(s, m.hours))) : [item('Nothing remarkable yet.', '')]));

    // Each fold says the one thing most worth knowing, so that it needn't be opened.
    const line = (id: string, text: string): void => { $(`${id}-line`).textContent = text; };
    const here = townsfolk(s).filter((v) => !died(v.id) && !missing(v.id));
    const gone = townsfolk(s).filter((v) => missing(v.id)).map((v) => v.name);
    const awkward = here.filter((v) => riftWith(s, v.id)).map((v) => v.name);
    const closest = here.filter((v) => !riftWith(s, v.id)).sort((a, b) => s.friends[b.id] - s.friends[a.id])[0];
    line('friends', gone.length ? `${gone.join(' and ')} ${gone.length > 1 ? 'are' : 'is'} ${s.calling?.drowned === null ? 'missing' : 'gone'}` : `${closest ? `Closest to ${closest.name}` : ''}${closest && awkward.length ? ', ' : ''}${awkward.length ? `${closest ? 'awkward' : 'Awkward'} with ${awkward.join(' and ')}` : ''}`);
    if (deep) line('calling', deep.drowned !== null ? 'It came up, and stayed up' : deep.solved === null ? 'Something is wrong with it' : `${deep.wake < 0.05 ? 'Asleep' : 'Stirring'}, ${deep.kept} night${deep.kept === 1 ? '' : 's'} kept`);
    line('makes', g.project ? `${begun(g.project) ? 'Building' : 'Wants to build'} ${g.project.design.name}` : made[0]?.design.name ?? 'Nothing yet');
    const counts = [[g.pastimes.length, 'game'], [g.riddles.made, 'riddle'], [g.programs.length, 'program'], [g.robot.name ? 1 : 0, 'robot']] as const;
    line('plays', counts.filter(([n]) => n).map(([n, word]) => `${n} ${word}${n === 1 ? '' : 's'}`).join(', ') || 'Nothing yet');
    line('thinks', q ? `Wondering: ${questionText(q.matter)}?` : [...g.self].sort((a, b) => b.since - a.since)[0]?.text ?? 'He hasn’t wondered yet');
    line('past', recent[0]?.text ?? 'Nothing remarkable yet');
    line('good', `Best at ${best[0]!.k}${food ? `, loves ${foodName(food)}` : ''}`);
    $('facts-part').hidden = !keen.some((i) => i.facts.length);
  }
}

/** Thought bubble pinned above his head. Timed in real seconds so it stays readable at any speed. */
/** A smaller bubble for one of the neighbours. */
export function neighbourBubble(kind = 'theirs'): Bubble {
  const el = document.createElement('div');
  el.className = `bubble ${kind}`;
  $('thought').after(el);
  return new Bubble(el, 60);
}

export class Bubble {
  private el: HTMLElement;
  private seen = -1;
  private left = 0;
  private held = 0;
  private side: Side = 'own';
  private at = { x: 0, box: null as Box | null };
  /** `top` is as high as it may be pushed: Biscuit’s stays clear of the buttons, the others stay over their own heads. */
  constructor(el: HTMLElement = $('thought'), private top = 150) { this.el = el; }
  update(dt: number, thought: SimState['thought'] | null, x: number, y: number): void {
    this.left -= dt;
    this.held += dt;
    if (thought && thought.n !== this.seen && (this.held > 1.6 || this.left <= 0)) {
      this.seen = thought.n;
      this.el.textContent = thought.text;
      this.left = 5.5;
      this.held = 0;
    }
    const show = thought !== null && this.left > 0 && y > 40 && y < innerHeight + 40 && x > -40 && x < innerWidth + 40;
    this.el.classList.toggle('show', show);
    const half = this.el.offsetWidth / 2 + 8;
    const card = $('card').hidden ? $('ask') : $('card');
    // Stay clear of the card when it sits to the side.
    const right = !card.hidden && innerWidth > 700 ? card.offsetLeft : innerWidth;
    const cx = Math.max(half, Math.min(right - half, x));
    this.at = { x, box: show ? { x: cx, y: Math.max(y, this.top), w: this.el.offsetWidth, h: this.el.offsetHeight, side: this.side } : null };
    if (!show) this.draw(cx, Math.max(y, this.top));
  }
  private draw(cx: number, y: number): void {
    this.el.style.translate = `calc(${cx}px - 50%) calc(${y}px - 100%)`;
    // The dots lean towards whoever is thinking, without leaving the bubble.
    const reach = Math.max(0, this.el.offsetWidth / 2 - 14);
    this.el.style.setProperty('--tail', `${Math.max(-reach, Math.min(reach, this.at.x - cx))}px`);
  }
  /** Once they have all been updated: draws the ones showing, clear of each other. The first gets first say. */
  static arrange(all: readonly Bubble[]): void {
    const up = all.filter((b) => b.at.box);
    settle(up.map((b) => b.at.box!), innerWidth).forEach((box, i) => {
      const b = up[i]!;
      b.side = box.side;
      b.draw(box.x, box.y);
    });
  }
}
