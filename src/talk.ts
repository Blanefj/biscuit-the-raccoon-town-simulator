import { partText } from './sim/bot';
import { botDoing, tapeText } from './sim/robot';
import { seasonOf } from './sim/calendar';
import { BOOKS, bookOf } from './sim/books';
import { called as nameOf, knows } from './sim/friend';
import { planText, suspects, TRIED, tryText } from './sim/calling';
import { lately, riftWith } from './sim/heart';
import { front, mattering } from './sim/story';
import { recipeText } from './sim/dairy';
import { kiteText, wentText } from './sim/kite';
import { styleText, treeText } from './sim/bonsai';
import { answerTo, riddleText } from './sim/riddles';
import { jarText, loafText } from './sim/sourdough';
import { calls, onToday } from './sim/fair';
import { roomText } from './sim/home';
import { thingOf } from './sim/things';
import { hatText, TURNED } from './sim/hat';
import { CAME as ROOTED } from './sim/roots';
import { CAME, wheelText } from './sim/pastry';
import { stageOf } from './sim/loss';
import { actOf, SKILLS, type Creation, type Interest, type Skill } from './sim/growth';
import { onTrial, ruleText } from './sim/rules';
import { aimName, itemName, KINDS, mutter, placeName, stepText } from './sim/aims';
import { listing, onSlate } from './sim/code';
import { onHisMind } from './sim/heard';
import { foodName, openNow } from './sim/mind';
import type { Pastime } from './sim/pastimes';
import type { About } from './sim/self';
import type { FoodId, Need, SimState } from './sim/state';
import { place, PLACES, type PlaceId, type Pt } from './sim/town';
import { wordsOf } from './sim/notes';
import { villager, VILLAGERS, townsfolk, type VillagerId } from './sim/villagers';
import { doingNow } from './ui/watch';

/**
 * What Biscuit says when somebody asks him something. Every answer is put together from what is really in his head at
 * that moment. It only ever reads: being asked changes nothing about him, so he stays the same Biscuit for everyone.
 */
export interface Chat { turn: number; last: string; /** Has he already said that he's asleep? */ dozing: boolean }
export const newChat = (): Chat => ({ turn: 0, last: '', dozing: false });

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
const list = (a: readonly string[]): string => (a.length < 2 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]!}`);
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

const PRESENT: Record<string, string> = { has: 'have', is: 'am', wants: 'want', needs: 'need', hates: 'hate', knows: 'know', makes: 'make', does: 'do', likes: 'like', loves: 'love', built: 'built' };
/** Turns a sentence about him into one by him. */
export function mine(text: string): string {
  return text.replace(/’/g, '\u2019')
    .replace(/\b(He|he)\u2019s (been|made|never been|had|got|done)\b/g, 'I\u2019ve $2').replace(/\b(He|he)\u2019s\b/g, 'I\u2019m').replace(/\b(He|he)\u2019d\b/g, 'I\u2019d').replace(/\b(He|he) hasn\u2019t\b/g, 'I haven\u2019t').replace(/\b(He|he) isn\u2019t\b/g, 'I\u2019m not')
    .replace(/\b(?:He|he) ([a-z]+)\b/g, (_, v: string) => `I ${PRESENT[v] ?? v}`).replace(/\b(?:He|he)\b/g, 'I')
    .replace(/\bhimself\b/g, 'myself').replace(/\b(H|h)is\b/g, (_, h: string) => (h === 'H' ? 'My' : 'my')).replace(/\bhim\b/g, 'me').replace(/\bBiscuit\u2019s\b/g, 'my');
}

/** The question in plain lower-case words, with the ways people type on phones ironed out. */
export function tidy(raw: string): string {
  return ` ${raw.normalize('NFKC').toLowerCase().replace(/[‘’`]/g, "'").replace(/\b(what|where|who|how|that|it|he)'?s\b(?! (?:house|friends|diary|day)\b)/g, '$1 is').replace(/\bi'm\b/g, 'i am').replace(/[^\p{L}\p{N}' ]/gu, ' ')
    .replace(/\b(u|ya|yu)\b/g, 'you').replace(/\br\b/g, 'are').replace(/\bur\b/g, 'your').replace(/\bwat\b/g, 'what').replace(/\by\b/g, 'why').replace(/\bgonna\b/g, 'going to').replace(/\bfavorite\b/g, 'favourite')
    // Some people talk about him to his face.
    .replace(/\b(is|does|did|has|was|will|would|can) (he|biscuit)\b/g, (_, v: string) => `${({ is: 'are', does: 'do', has: 'have', was: 'were' } as Record<string, string>)[v] ?? v} you`).replace(/\b(his|biscuit's)\b/g, 'your').replace(/\b(him|he)\b/g, 'you')
    .replace(/\b(hey|hi|hello|ok|okay|so|well|um)? ?biscuit\b/g, '$1').replace(/\s+/g, ' ').trim()} `;
}

const at = (id: PlaceId): string => ({ house: 'at my house', library: 'at the library', bakery: 'by the bakery', cafe: 'at the café', market: 'at the market', garden: 'in the garden', park: 'in the park', pond: 'by the pond', hill: 'up on the stargazing hill' } as const)[id];
function whereabouts(p: Pt): string {
  const near = [...PLACES].map((q) => ({ q, d: Math.hypot(q.x - p.x, q.y + 40 - p.y) })).sort((a, b) => a.d - b.d)[0]!;
  return near.d < 260 ? at(near.q.id) : `not far from ${near.q.id === 'house' ? 'my house' : `the ${place(near.q.id).name.toLowerCase()}`}`;
}
const dayAgo = (s: SimState, hours: number): string => { const d = Math.floor(s.hours / 24) - Math.floor(hours / 24); return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };

export function answer(raw: string, s: SimState, chat: Chat): string {
  let q = tidy(raw);
  const more = /^ (and|more|go on|tell me more|what else|anything else|really|and then|then what|like what)( |$)/.test(q) || /\b(tell me more|anything else|what else)\b/.test(q);
  if (more && chat.last) q = chat.last; else if (q.trim()) chat.last = q;
  const n = chat.turn++;
  const said = reply(q, s, n);
  const again = chat.dozing;
  chat.dozing = s.body.pose === 'sleep';
  if (!chat.dozing) return said;
  return again ? `${['Mmf.', 'Zzz.', 'Mm?'][n % 3]!} ${said}` : `Mmf. I’m asleep, so this is me talking in it. ${said}`;
}

function reply(q: string, s: SimState, n: number): string {
  const g = s.growth;
  const has = (re: RegExp): boolean => re.test(q);
  const pick = (...lines: string[]): string => lines[n % lines.length]!;
  const words = new Set(q.trim().split(' '));

  if (has(/\b(suicid\w*|kill (myself|me)|want to die|end my life|(hurt|harm|cut)(ing)? myself|self harm)\b/)) {
    return 'That sounds really heavy, and I’m only a raccoon. Please tell someone you trust about it today. In the US and Canada you can call or text 988 at any hour, and anywhere else your local emergency number will help. I’d like you to be all right.';
  }
  if (!q.trim()) return pick('You didn’t say anything. That’s allowed.', 'I’m listening. My ears are up.');
  if (has(/^ (thanks?|thank you|cheers|ta)\b/)) return pick('You’re welcome. I liked being asked.', 'Any time. Well, not while I’m eating.');
  if (has(/^ (bye|goodbye|good ?night|night|see you|later)\b/)) return pick('Bye! I’ll be here. I live here.', 'Goodbye. I’ll carry on, then.');
  if (has(/\b(i am|i feel|feeling) (so |very |really |a bit |quite )?(sad|lonely|upset|unhappy|down|worried|scared)\b/)) return pick('Oh no. When I’m like that I find somebody to sit near. Or a bun. Is there somebody you could sit near?', 'I’m sorry. You can watch me for a while, if it helps. I’ll do something silly sooner or later.');

  if (has(/\b(your |a |the )(plan|plans|scheme|aim|goal|goals|mission)\b|\b(trying to do|planning|scheming|hoping to|want to do)\b/)) return aboutAim(s, n);
  if (has(/\b(carrying|holding|in your (bag|pockets?|paws)|have you got)\b/)) return g.doings.bag.length ? `${cap(list(g.doings.bag.map(itemName)))}. It’s for something.` : 'Nothing. My paws are free and it feels strange.';
  if (has(/\b(experiments?|worked out|tested|proved?)\b/) && g.doings.known.length) return g.doings.known[g.doings.known.length - 1 - (n % g.doings.known.length)]!.text;
  const wish = g.wishes.open;
  if (has(/\bwish(es|ed|ing)?\b/)) return wish ? `${wish.said} I haven’t told anybody. Well, now I have.` : pick('Nothing just now. I had a bun.', 'I’m between wishes. They come when I’m stuck on something.');
  if (g.riddles.made && has(/\b(riddles?|slate)\b/)) {
    const { up, past, known } = g.riddles;
    const x = up ?? past[n % past.length];
    if (known.length && has(/\b(learn\w*|found out|good|secret)\b/)) return `I’ve found this out about riddles: ${known[n % known.length]!.text}`;
    if (x && has(/\b(answer|give up|solve)\b/)) return `It’s ${answerTo(x)}. ${x === up ? 'Don’t tell anyone. It’s still up.' : 'Everybody knows that one now.'}`;
    if (x) return `${riddleText(x)} …You can ask me for the answer. I’d rather you had a think first.`;
  }
  if (g.bonsai.tree && has(/\b(bonsai|little tree|tiny tree|small tree|your tree)\b/)) {
    const b = g.bonsai;
    if (b.known.length && (n % 3 === 1 || has(/\b(learn\w*|found out|know)\b/))) return `I’ve found this out: ${b.known[n % b.known.length]!.text}`;
    return `It lives by my front door. It’s ${treeText(b.tree!)}. One day it’ll be ${styleText(b.tree!)}. I haven’t told it when.`;
  }
  if (has(/\b(tam|otter|tent|camp\w*|newcomer|new neighbou?r)\b/) && s.camp?.met) return s.camp.stage === 'home' ? 'Tam? Tam lives here now. On a boat, with a chimney. I was there when it was only a tent.' : s.camp.stage === 'gone' ? 'Tam’s gone. There’s a square of yellow grass by the river. I check it.' : 'Tam’s camping by the river. Tam says it’s only for a bit. I’m not asking how long a bit is, in case it hears me.';
  const f = g.fair;
  if (has(/\b(juniper|squeezebox|music|tunes?|songs?)\b/) && f.tunes.length) return `Juniper’s tunes? I’ve got ${f.tunes.length === 1 ? 'one' : f.tunes.length} of them. The one in my head just now is “${f.tunes.at(-1)!}”.`;
  if (has(/\b(pim|trader|cart)\b/) && f.met.includes('pim')) return 'Pim’s a mole with a cart. Pim doesn’t live anywhere, on purpose. I’ve thought about that a lot.';
  if (has(/\b(contest|competition|ribbon|longest)\b/) && f.entered) return f.won ? `I’ve won the longest fish ${f.won === 1 ? 'once' : `${f.won} times`}. There’s a ribbon. I don’t like to go on about it. It’s red.` : 'I’ve been in the contest for the longest fish. I haven’t won. The fish and I are talking about it.';
  if (has(/\b(birthday|party|festival|holiday|celebrat\w*|happening today|today in (town|mossbell))\b/)) { const on = onToday(s); if (on) return `${calls(on)}. I’ve been thinking about it since breakfast.`; }
  if (has(/\b(furniture|rug|blanket|shelf|decorat\w*|your (house|home|room|wall|bed))\b/) && !has(/\bwhere\b/)) {
    const room = roomText(s);
    const x = room[n % room.length]!;
    return `I’ve got ${x.name.replace(/\bhis\b/g, 'my').replace(/\bhe keeps\b/g, 'I keep').replace(/\bhe\b/g, 'I')} ${x.where}. ${x.says}`;
  }
  if (g.museum.since !== null && has(/\b(museum|collection|fossils?|shells?|bugs?|label|donat\w*)\b/)) {
    const m = g.museum;
    const last = m.pieces.at(-1);
    if (m.find && n % 3 === 0) return `I’ve got ${thingOf(m.find.id).name} to think about. I haven’t decided where it lives yet.`;
    if (!last) return 'It’s a room with shelves and no things. I’m the one who finds the things. I’m looking.';
    const x = n % 2 ? m.pieces[n % m.pieces.length]! : last;
    return `There ${m.pieces.length === 1 ? 'is one thing' : `are ${m.pieces.length} things`} in my museum. ${x === last ? 'The newest' : 'One of them'} is ${thingOf(x.id).name}. The label says: “${x.words}”`;
  }
  if (g.sourdough.jar && has(/\b(sourdough|bread|loaf|loaves|dough|starter|jar)\b/)) {
    const b = g.sourdough;
    const last = b.loaves.at(-1);
    if (b.known.length && (n % 3 === 1 || has(/\b(learn\w*|found out|know|secret)\b/))) return `I’ve found this out: ${b.known[n % b.known.length]!.text}`;
    if (b.share) return 'I’ve got a loaf! A good one. I’m going to take it to somebody. I’ve only had the end.';
    if (b.dough) return `There’s dough getting bigger on my table. I’m not looking at it. I’ve ${last ? `made ${b.baked === 1 ? 'one loaf' : `${b.baked} loaves`} before, and the last was ${loafText(last)}` : 'never done this before'}.`;
    return `My jar is called ${b.jar!.name}. It’s ${jarText(b.jar!)}. ${last ? `Last time I got ${loafText(last)}.` : 'We haven’t made any bread yet. We’re working up to it.'}`;
  }
  if (g.roots.found && has(/\b(roots?|bridges?|willow|knots?|ferry)\b/)) {
    const b = g.roots;
    if (b.known.length && has(/\b(learn\w*|found out|know|knots?)\b/)) return `I’ve found this out: ${b.known[n % b.known.length]!.text}`;
    if (b.girth >= 1) return b.slept === null ? 'My root bridge is ready. I can tell. It’s stopped wobbling when I look at it.' : `I grew it out of a willow root, where the ferry used to cross. I’ve slept on it ${b.naps === 1 ? 'once' : `${b.naps} times`}.${b.told.length && n % 2 ? ` ${list(b.told.map((w) => villager(w).name))} had something to say about it.` : ''}`;
    if (b.over) return b.wet ? 'It’s over the river, but it isn’t strong enough yet. Ask me how I know.' : 'It’s got to the other side! It’s only thin. I’m waiting for it to get fat.';
    return b.tied ? `It’s ${b.reach > 0.7 ? 'most of the way' : b.reach > 0.4 ? 'about half the way' : 'a little way'} over the river. I used Fergus’s knot. Now I’m waiting, which is most of it.` : b.goes.length ? `I’m trying to help a willow root across the river. Last time, ${ROOTED[b.goes.at(-1)!.q]}.` : 'There’s a willow root going out over the river, where the ferry was. I think it wants to get across.';
  }
  if (g.hat.found && has(/\b(hats?|peg|sew\w*|stitch\w*)\b/)) {
    const h = g.hat;
    if (h.known.length && has(/\b(learn\w*|found out|know)\b/)) return `I’ve found this out: ${h.known[n % h.known.length]!.text}`;
    if (h.up) return h.fallen ? 'The wind’s had Fergus’s hat off its peg. I’m going to see to it.' : h.told.length && n % 2 ? `${list(h.told.map((w) => villager(w).name))} talked to me about it. You put up one tiny hat and people start telling you things.` : `It’s by the well, for Fergus. It’s ${hatText(h.up.c)}. I remember his being soft and green, so this one is too.`;
    return h.ready ? 'It’s finished. I’m waiting until I’m ready to hang it up.' : h.goes.length ? `I’m making a tiny one for Fergus. Last time I got ${TURNED[h.goes.at(-1)!.q]}.` : 'There’s an empty peg by the well. I keep thinking about Fergus’s hat.';
  }
  if (g.pastry.made && has(/\b(pastry|pastries|wheel)\b/)) {
    const p = g.pastry;
    const last = p.bakes.at(-1);
    if (p.known.length && (n % 3 === 1 || has(/\b(learn\w*|found out|know)\b/))) return `I’ve found this out: ${p.known[n % p.known.length]!.text}`;
    return p.wheel ? `Mine is ${wheelText(p.wheel.w)}. ${!last ? 'I haven’t cut anything yet.' : last.burnt ? 'Last tray burnt. Not the wheel’s fault.' : `Last time I got ${CAME[last.q]}.`}` : 'I’m between wheels.';
  }
  if (g.kites.made && has(/\bkites?\b/)) {
    const k = g.kites;
    const last = k.goes.at(-1);
    if (k.known.length && (n % 3 === 1 || has(/\b(learn\w*|found out|know)\b/))) return `I’ve found this out: ${k.known[n % k.known.length]!.text}`;
    if (k.oak && !k.kite) return 'The oak has got it. I’m waiting for the wind to have a word.';
    return k.kite ? `It’s ${kiteText(k.kite.r)}. ${last ? `Last time I flew one it ${wentText(last.q)}.` : 'I haven’t flown it yet.'}` : 'I haven’t got one just now. I need sticks, and a bit of nerve.';
  }
  if ((g.dairy.batch || g.dairy.tries.length) && has(/\bchees\w*\b/) && has(/\b(mak(e|es|ing)|made|batch|your|going|learn\w*|recipe|how)\b/)) {
    const d = g.dairy;
    const last = d.tries.at(-1);
    if (d.batch && (!last || n % 2 === 0)) return `There’s one on the go: ${recipeText(d.batch.r)}. I’m trying not to peek.`;
    return d.known.length && n % 3 === 2 ? `I’ve found this out: ${d.known[n % d.known.length]}` : `My last go came out as ${last!.got}. That was ${recipeText(last!.r)}.`;
  }
  if (has(/\b(rules?|your own code|rewr[io]t\w*)\b/)) {
    const k = g.code;
    const r = k.rules[n % (k.rules.length || 1)];
    return r ? `${n % 3 === 2 && k.changes.length ? 'Last thing I changed: ' + k.changes.at(-1)!.text.replace(/^He /, 'I ').replace(/\bhis\b/g, 'my').replace(/\bhimself\b/g, 'myself') : `One of mine says: “${ruleText(r)}” ${onTrial(r) ? 'I’m still testing it. I toss a coin.' : r.worth > 0.015 ? 'It’s a good one.' : 'I’ve got my doubts.'}`}` : 'I haven’t written any yet. I’m watching how things go first.';
  }
  const coded = s.growth.programs.find((p) => q.includes(` ${bare(p.name)} `));
  const tin = s.growth.robot;
  if (tin.found && (has(/\b(robots?|tin|clockwork)\b/) || (tin.name && q.includes(` ${bare(tin.name)} `)))) return aboutRobot(s, q, n);
  if (coded || !has(/\b(good|better|best|bad) at\b/) && has(/\b(cod(e|es|ing)|program\w*|bugs?|chalk|debug\w*|algorithms?)\b/)) return aboutCode(s, coded ?? null, q, n);
  // ---- Whoever is asking could be the voice, as far as he knows.
  if (has(/\bdream\w*\b/)) {
    const ofYou = [...g.murks.past].reverse().find((d) => d.of === 'voice');
    if (has(/\b(me|voice|reader)\b/)) return ofYou ? `If that’s you, yes. ${ofYou.said}` : 'I don’t think so. Not yet. What would you be doing in it?';
    const d = g.murks.past.at(-1);
    if (d && !has(/\bcheese\b/)) return d.said;
  }
  // ---- The books, if Otto has lent him one.
  const { shelf } = g;
  const lately = shelf.past.at(-1);
  // The Bible comes in volumes. Asked about all of it, he goes by the one he has read last.
  const meant = BOOKS.filter((b) => has(b.also));
  const titled = meant.find((b) => has(new RegExp(b.title.toLowerCase().replace(/^the /, '').replace(',', ',?')))) ?? (meant.length > 1 ? meant.find((b) => b.id === lately?.book) ?? [...shelf.wholes].reverse().map((w) => meant.find((b) => b.id === w.book)).find((b) => b) : undefined) ?? meant[0];
  if (shelf.book && lately && (titled || has(/\b(books?|philosoph\w*|novels?)\b/) || has(/\byou (reading|read)\b/) && !has(/\bread (about|minds?|my)\b/))) {
    const b = bookOf(shelf.book);
    const whole = shelf.wholes.find((x) => x.book === titled?.id) ?? (titled ? undefined : shelf.wholes[n % (shelf.wholes.length || 1)]);
    const p = titled ? [...shelf.past].reverse().find((x) => x.book === titled.id) : lately;
    if (titled && whole) return `I’ve read all of that one. ${whole.text}`;
    if (titled && !p) return titled.id === b.id ? 'That’s the next one. Otto has it ready for me.' : 'I haven’t got to that one yet. Otto says there’s no hurry.';
    if (!titled && has(/\b(finish\w*|the end|how many|have you read|favourite|best)\b/)) return shelf.wholes.length ? `I’ve read ${list(shelf.wholes.map((x) => bookOf(x.book).title))} right to the end. ${whole!.text}` : `I haven’t got to the end of one yet. I’m on ${b.title}.`;
    if (n % 3 === 2) return `There was a part called “${p!.name}”. I thought: ${p!.made}`;
    return `${p!.book === shelf.book ? `${b.title}. Otto lent it to me.` : `I’ve just had ${bookOf(p!.book).title}. ${b.title} is next.`} The last thing I thought was: ${p!.made}`;
  }
  // ---- The big questions, unless he is only being asked what he has read or why he chose his lunch.
  const deep = has(/\b(know|learn\w*|found out|tell me( more)?|read) about\b|\bwhy\b/) ? null : has(/\b(simulat\w*|computer|numbers|this world|your world|mossbell real|is (any of )?(this|it) real)\b/) ? 'world' : has(/\b(conscious\w*|self|soul|what (do you think )?you (really )?are|who (do you think )?you (really )?are|exist\w*|aware|understand yourself)\b/) ? 'me'
    : has(/\b(free will|make (your own )?(decisions|choices)|choose|decide for yourself)\b/) ? 'mind' : has(/\b(who made (you|this|mossbell)|creator)\b/) ? 'others' : has(/\b(believe|beliefs)\b/) && !has(/\bghosts?\b/) ? 'any' : null;
  if (deep) return self(s, deep, n);

  const called = s.calling;
  if (called && has(/\b(well|creatures?|voices?|stairs|sleepwalk\w*|footprints?|ritual|logbook|scared|afraid|frightened)\b/) && !has(/\bas well\b/)) { const told = aboutWell(s, n); if (told) return told; }
  if (called && has(/\b(where|find|missing|gone|seen|happened)\b/)) {
    const t = called.taken.find((x) => x.known && words.has(x.who));
    if (t) return called.drowned !== null ? `${villager(t.who).name} isn’t coming back. I keep looking at the door anyway.` : `${villager(t.who).name}’s down there. I know how that sounds. I’m going to get ${villager(t.who).name} back.`;
  }
  if (s.lost && (has(/\b(fergus|die[ds]?|dead|death|grave|buried|gone)\b/))) {
    const stage = stageOf(s.lost, 'biscuit');
    return stage === 0 ? 'Fergus? Somewhere by the river, I expect. He’s always somewhere by the river.' : stage < 3 ? 'He’s having a very long sleep. I didn’t like to wake him.'
      : stage === 3 ? 'I don’t know. He won’t wake up. I keep going to look.' : s.lost.grave ? 'He’s by the river, under the good stone. He died. I still think of things to tell him.' + (g.keeps.stories.length ? ` ${g.keeps.stories.find((x) => x.who === s.lost!.who && !x.text.includes('good stone'))?.text ?? ''}`.trimEnd() : '') : 'Fergus died. He’s still lying there. I can’t move him by myself.';
  }
  // ---- Talks he has had
  if (g.talks.past.length && has(/\b(talk\w*|convers\w*|say|said|chat\w*)\b/)) {
    const who = VILLAGERS.find((v) => new RegExp(`\\b${v.id}\\b`).test(q))?.id;
    const x = g.talks.past.filter((p) => p.who === who).at(-1);
    if (x) {
      const theirs = x.lines.filter((l) => l.by !== 'biscuit');
      return `We talked about ${x.about.replace(/\bhe had\b/g, 'I’d')}. ${villager(x.who).name} said: “${theirs[n % theirs.length]!.text}” ${x.kept}`;
    }
  }
  // ---- Things with names come first: his creations, inventions, interests and neighbours.
  const named = subject(q, words, s);
  if (named?.kind === 'project') return building(s, n);
  if (named?.kind === 'made') return aboutMade(s, named.it, q, n);
  if (named?.kind === 'pastime') return aboutPastime(s, named.it, n);
  if (named?.kind === 'interest') return aboutInterest(named.it, n);
  if (named?.kind === 'friend') return aboutFriend(s, named.it, q, n);
  if (named?.kind === 'past') return `I used to think about ${named.it} all the time. Then one day I didn’t. It’s still nice to hear the word.`;

  // ---- Asked to do something: he doesn't take orders, and says so nicely.
  if (has(/^ (please |now )?(can|could|will|would) you (please )?(go|come|eat|build|make|say|stop|sleep|dance|get|do|give|fetch|find|visit|play|jump|wave|sing|be)\b/) || has(/^ (please |now )?(go|come|eat|build|make|stop|sleep|dance|get|give|fetch|visit|play|jump|wave|sing|look)\b/) || has(/\byou should\b/)) {
    return pick('That’s a good idea, but I can only do the things I decide on by myself. I tried being told once. It didn’t take.', `I heard you! I’m going to carry on, though. I’m ${mine(doingNow(s))}.`, 'I’ll do what I was going to do anyway. If it turns out to be the same thing, we’ll both be pleased.');
  }
  if (has(/\b(real|alive|ai|a? ?robot|a computer|a program|chat ?gpt|gemini|claude|a bot)\b/) && has(/\b(you|your)\b/)) return pick('I’m a raccoon in a very small town made of numbers. What I tell you is really what’s in my head, and nobody is making it up for me.', 'Real enough to be hungry. I live in a computer, but I decide things for myself in here.');
  if (has(/\b(did you hear|do you remember what i|what did i (say|tell)|what have i (said|told)|(the|a) voice|what i (said|told))\b/)) {
    const m = [...s.memories].reverse().find((x) => x.act === 'heard' || x.act === 'word');
    if (!m) return 'I haven’t heard anything yet. I’m listening, though.';
    return `${cap(dayAgo(s, m.hours))}: ${told(m.text)}${onHisMind(s) ? ` ${s.growth.told!.thought}` : ' I still think about it sometimes.'}`;
  }
  const { friend } = g;
  if (knows(s) && has(/\b(who am i|who i am|know me|my name|about me|my letters?|think of me|picture me|imagine me)\b/)) {
    const bit = friend.says[n % (friend.says.length || 1)];
    return pick(`If you’re ${nameOf(s)}, then yes. ${bit ? `You said “${bit}”` : 'You wrote to me.'} I’ve still got the letter.`, `${nameOf(s) === 'the voice' ? 'You might be the voice' : `You might be ${nameOf(s)}`}. I can’t tell from here.${friend.picture ? ` ${friend.picture}` : ''}`, friend.ask ? `If you’re the one who wrote to me, there’s something I’ve been wanting to ask. ${friend.ask}` : `I’ve only got the one friend I’ve never seen. If that’s you, hello.`);
  }
  if (!s.me && friend.post.some((p) => p.found && p.read === null) && has(/\b(letters?|post|mail)\b/)) return 'There’s one on my step with my name on it! I haven’t opened it yet. I keep looking at it.';
  if (knows(s) && has(/\b(the|a|your|any) (letters?|post|mail)\b/)) return `I’ve had a real letter, from ${nameOf(s)}. ${friend.says[0] ? `It said “${friend.says[0]}”` : 'It was all for me.'} I keep it in the tin with the good buttons.`;
  if (has(/\b(can|do) you (hear|see|know) (me|i|that i|who i)\b/)) return pick('I can tell that somebody’s asking. I can’t see you. Are you a raccoon?', 'I can hear the question, but not the person. It’s like post.');
  if (has(/\b(love|like|miss) me\b/)) return pick('I don’t know you very well, but you ask good questions, and that’s how it usually starts.', 'You came to visit, didn’t you? That counts for a lot with me.');
  if (has(/\b(who are you|your name|what are you$|what are you $|about yourself|what kind of animal)\b/) || q === ' what are you ') return `I’m Biscuit. I’m a raccoon. I live in Mossbell, and I’ve been here for ${Math.floor(s.hours / 24) + 1} days. I like snacks and finding things out.`;
  if (has(/\bhow old\b/)) return `I’ve had ${Math.floor(s.hours / 24) + 1} days in Mossbell. Before that I wasn’t counting.`;
  if (has(/^ (hi|hello|hey|hiya|howdy|good (morning|afternoon|evening)|yo|sup)( there)? $/)) return pick(`Hello! I’m ${mine(doingNow(s))}.`, 'Hello, voice. What do you want to know?', `Oh! Hello. ${mood(s)}`);

  if (has(/ can you /)) { const able = ABLE.find(([re]) => re.test(q)); if (able) return skills(s, q); }
  if (has(/\b(scared|afraid|ghosts?|frighten\w*|spooky|monsters?)\b/)) return pick('Only fog. There was something in it once. It turned out to be my tail, but it was very convincing.', 'I’m brave until about ten o’clock. Then I’m mostly under the blanket.');
  if (has(/\bbor(ed|ing)\b/)) return s.needs.fun < 0.35 ? 'I am, a bit. I’m about to do something about it.' : 'Not just now. When I am, I go and find something shiny, or make up a game.';
  if (has(/\b(like|enjoy|love) (it here|living|being (here|a raccoon))\b/)) return 'I do. Everything’s about the right distance away, and people leave their bins out.';
  if (has(/\b(sleep|slept) (well|ok|okay|all right|alright)\b/)) return s.needs.energy > 0.6 ? 'Very well, thank you. I did it with my whole body.' : 'Not enough. There should be more night in it.';
  if (has(/\byou (reading|studying)\b/) && !['read', 'study', 'atlas'].includes(s.doing?.id ?? '')) return `Nothing this minute. ${s.growth.interests[0] ? `Next time I’m at the library, I’ll look up ${s.growth.interests[0].name}.` : 'I like the ones with maps.'}`;
  if (has(/\bhow (was|is) your (day|morning|afternoon|evening)\b/)) return `${mood(s)} ${past(s, ' today ', n)}`;

  // ---- Why
  if (has(/\bwhy\b|\bhow come\b|\bwhat for\b/)) {
    if (has(/\b(build|building|make|making|built)\b/) && g.project) return `${g.project.design.purpose} That’s why. I’d been wanting to make something, and that was the something.`;
    if (has(/\b(sad|grumpy|happy|hungry|tired|lonely|cross|joyful|sleepy|mood|feel\w*)\b/)) return mood(s);
    return why(s);
  }
  // ---- Next, instead, plans
  if (has(/\b(next|later|tomorrow|plans?|planning|going to do|after (this|that)|soon)\b/)) return next(s, n);
  if (has(/\b(else|instead|nearly|almost|consider\w*)\b/)) return s.doing?.tempted.length ? `I nearly went for ${mine(list(s.doing.tempted))}. It was close.` : 'Not this time. My feet had already decided.';
  // ---- Notes he has left
  if (has(/\b(notes?|letters?)\b/) && g.notes.length && !has(/\bmusic\b/)) {
    const to = VILLAGERS.find((v) => new RegExp(`\\b${v.id}\\b`).test(q))?.id;
    const x = [...g.notes].reverse().find((y) => !to || y.to === to);
    if (x) return `I left ${x.to ? `${villager(x.to).name} a note` : 'a note'} ${placeName(x.spot).replace('his', 'my')}. It says: “${wordsOf(x)}”${x.reply ? ` And I got one BACK. “${x.reply}”` : ''}`;
  }
  // ---- What he has kept for good
  const matters = front(s).filter((m) => m.said.length);
  if (matters.length && has(/\b(matters?|important|weigh\w*|worr\w*|bother\w*|troubl\w*|on your mind|deep down|big(gest)? thing|really feel\w*)\b/) && !has(/\b(ever|always|memor\w*|remember)\b/)) {
    const m = matters[n % matters.length]!;
    return `${m.said.at(-1)!.text} That’s about ${m.about}.${m.said.length > 1 ? ` It used to be more like this: ${m.said[0]!.text}` : ''}`;
  }
  if (g.keeps.stories.length && has(/\b(long ago|long time ago|never forget|always remember|(remember|matters?) (the )?most|(favourite|oldest|first|best|important) memor(y|ies)|your (whole )?life|life story|life been|tell me a story|your (story|stories|memories)|do you remember)\b/)) {
    if (g.keeps.gist && has(/\blife\b|\byour story\b/)) return g.keeps.gist;
    const x = g.keeps.stories[g.keeps.stories.length - 1 - (n % g.keeps.stories.length)]!;
    return `${x.text} That was day ${x.day}. I’m keeping that one.`;
  }
  // ---- What happened
  if (has(/\b(yesterday|last night|today|this (morning|afternoon|evening)|remember|memory|memories|happened|diary|been up to|been doing|did you do|have you done|(best|worst) (day|thing)|news|lately|recently)\b/)) return past(s, q, n);
  // ---- Making things
  if (has(/\bwhat (have|did) you (made|make|built|build|created|create)\b|\b(things|stuff) you (have )?(made|built|make)\b|\byour (creations|buildings|things)\b/)) return madeThings(s, n);
  if (has(/\b(build|building|making|make|construct\w*|project|working on|wood|materials|finished|finish|done yet)\b/)) return building(s, n);
  if (has(/\b(invent\w*|games?|pastimes?|play|playing|hobby|hobbies)\b/)) {
    const [p] = [...g.pastimes].sort((a, b) => b.made - a.made).slice(n % Math.max(1, g.pastimes.length));
    return p ? aboutPastime(s, p, n) : 'I haven’t invented anything to do yet. I can feel one coming, though. It’s like a sneeze.';
  }
  // ---- His head
  if (has(/\b(learn\w*|know about|facts?|found out|find out|discover\w*|looked up|teach me|something interesting)\b/)) {
    const known = g.interests.flatMap((i) => i.facts.map((f) => ({ i, f })));
    const k = known[known.length - 1 - (n % Math.max(1, known.length))];
    if (k) return `Listen to this. ${last(k.f.text)} I found that out about ${k.i.name}.`;
    return g.interests[0] ? `Not enough yet. I want to know about ${g.interests[0].name}, and I keep starting with the pictures.` : 'I learned that you can’t un-wash a bun. That was a hard day.';
  }
  if (has(/\b(think\w*|mind|thought|thoughts|wonder\w*|interest\w*|curious|obsessed|dream\w*|ideas?|into|wish)\b/)) return thinking(s, n);
  // ---- Favourites and tastes
  if (has(/\b(food|eat|eating|snack|snacks|hungry|buns?|cheese|berries|fish|cocoa|carrots?|toast|scraps|bins?|dinner|lunch|breakfast|taste)\b/)) return food(s, q, n);
  if (has(/\b(friends?|friendly|neighbours?|neighbors?|who do you (like|know)|lonely|best friend|people)\b/)) {
    const best = townsfolk(s).sort((a, b) => s.friends[b.id] - s.friends[a.id]);
    const good = best.filter((v) => s.friends[v.id] >= 0.35);
    return good.length ? `${list(good.map((v) => v.name))}. ${good.length > 1 ? `If I had to choose, ${good[0]!.name}, but don’t say so.` : 'It’s a short list, but it’s a good one.'}` : `I’m working on it. I know ${best[0]!.name} a bit.`;
  }
  if (has(/\b(good at|skills?|best at|practi\w+|talent\w*|can you)\b/)) return skills(s, q);
  if (has(/\bfavourite\b.*\b(place|spot|where)\b|\bplace\b.*\blike\b/)) {
    const top = best(s.placeLove);
    return top ? `I like it ${at(top).replace(/^at my house$/, 'at home')}. Good things keep happening to me there.` : 'I haven’t decided. I’m still sniffing them all.';
  }
  if (has(/\bfavourite\b/)) return `To eat? ${food(s, ' food ', 0)} ${madeThings(s, 1)}`;
  if (has(/\b(where)\b/)) return `I’m ${s.body.inside ? `inside the ${s.body.inside === 'cafe' ? 'café' : s.body.inside}`.replace('the house', 'my house') : whereabouts(s.body)}. ${s.doing?.stage === 'walk' ? 'I’m on my way somewhere, so that’ll be wrong in a minute.' : 'You can come and look.'}`;
  if (has(/\b(feel\w*|how are you|how is it going|are you (ok\w*|happy|sad|tired|sleepy|bored|cross|grumpy|lonely|well|cold|wet|alright|all right)|mood|you alright|how do you do)\b/)) return mood(s);
  const time = seasonOf(s);
  if (time && has(/\b(snowm[ae]n)\b/)) { const m = g.year.snowman; return m ? `That’s ${m.name}, in the meadow. We don’t talk much. One of us can’t.` : g.year.melted.length ? `I had one called ${g.year.melted.at(-1)}. It went. I kept the carrot.` : 'A person made of snow? Can you DO that?'; }
  if (time && has(/\b(snow\w*|winter|spring|summer|autumn|fall|season\w*|leaves|blossom)\b/)) return { winter: s.snow && s.snow > 0.2 ? 'It’s winter. The town’s gone white and quiet. You can see where I’ve been, so I’ve stopped going to the bins the front way.' : 'It’s winter. The trees have got nothing on, and I can see my breath.', spring: 'It’s spring. The trees are pink, and bits of them keep landing on me.', summer: 'It’s summer. The evenings go on and on, and so do I.', autumn: 'It’s autumn. The leaves are letting go. I’ve been jumping on them, but kindly.' }[time];
  if (has(/\b(weather|rain\w*|sunny|sun|fog\w*|cloud\w*)\b/)) return ({ rain: 'It’s raining. I take it personally.', sun: 'It’s clear out. Good weather for lying on things.', fog: 'It’s foggy. Everything is a surprise.', snow: 'It’s SNOWING. It comes down without a sound, and then there’s a lot of it.', cloud: 'Cloudy. The sky has its lid on.' } as const)[s.weather.kind];
  if (has(/\b(what time|time is it|what day|which day|the time)\b/)) { const h = Math.floor(s.hours % 24); return `It’s about ${h % 12 === 0 ? 12 : h % 12} in the ${h < 5 ? 'middle of the night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}, on Day ${Math.floor(s.hours / 24) + 1}. My tummy agrees.`; }
  if (has(/\b(joke|funny)\b/)) return pick('What did the raccoon say to the bin? Nothing. You don’t warn them.', 'I know one about a boot, but it’s a bit old and it leaks.');
  if (has(/\b(town|mossbell|live here|home|house)\b/)) return 'Mossbell is small, and it smells of buns until about four. There’s a pond, a library, a very old oak and me.';
  if (has(/\b(doing|up to|busy|what are you|going on|happening)\b/) || has(/^ (what|status) $/)) return now(s, n);
  if (has(/^ (what|how|when|who|which) $/)) return now(s, n);
  // Nothing he could answer honestly, so he says so.
  return `${pick('I don’t know about that.', 'Hm. I turned that over, and there was nothing underneath.', 'That one’s too big for me.', 'I haven’t got an answer for that in my head.')} ${thinking(s, n)}`;
}

function aboutAim(s: SimState, n: number): string {
  const { aim: a, past, urges } = s.growth.doings;
  if (!a) return urges.length ? 'Not yet, but something’s happened, and I’m going to do something about it.' : past.length ? `I’m between plans. The last one was to ${aimName(past.at(-1)!)}. ${past.at(-1)!.done ? 'I did it.' : 'It didn’t work out.'}` : 'I haven’t got one yet. I can feel one arriving.';
  const t = a.steps[a.at]!;
  return n % 2 === 0 ? `I’m trying to ${aimName(a)}. ${last(a.why)}` : `I’m trying to ${aimName(a)}. The next bit is to ${stepText(t).replace(/\bhis\b/g, 'my')}. ${mutter(s) ?? 'I’m doing it now.'}`;
}
/** What he has learned about somebody's tastes, by getting it right or wrong. */
function tastes(s: SimState, id: VillagerId): string {
  const t = s.growth.doings.tastes;
  const yes = KINDS.filter((k) => (t[`${id}:${k}`] ?? 0) > 0.25).map(itemName);
  const no = KINDS.filter((k) => (t[`${id}:${k}`] ?? 0) < 0).map(itemName);
  return yes.length ? ` You can’t go wrong with ${yes[0]}. I found that out myself.` : no.length ? ` Don’t bring ${no[0]}. Trust me.` : '';
}
function aboutRobot(s: SimState, q: string, n: number): string {
  const b = s.growth.robot;
  if (/\b(where did|came? from|who (made|left|gave)|whose)\b/.test(q)) return 'It was outside my door one morning, on its side. Nobody’s said a word about it. I’ve stopped looking up the lane. Mostly.';
  if (b.mended === null) return b.work ? 'I’m mending a robot. It was outside my door. I’ve got one bit left over and I don’t know what of.' : 'There’s a broken robot outside my front door. It’s looking at me. I might see if I can mend it.';
  if (!b.name) return 'It’s mended! It does what you write on the paper in its chest. I’m deciding what I want. It’s harder than you’d think.';
  if (/\bwhy\b/.test(q)) return b.why;
  if (/\b(show|read|lines?|cod(e|es|ing)|programs?|wrote|written)\b/.test(q) && b.parts.length) { const p = b.parts[n % b.parts.length]!; return `Here’s the bit called “${p.name}”: ${partText(p).map((l) => l.trim()).join(', ')}. ${p.does}`; }
  if (/\bwhere\b/.test(q)) return `${b.name}? It’s ${botDoing(s)}. That’s all I can tell from here.`;
  if (b.todo.length) return `${b.name} isn’t finished. ${b.wants} I’ve still got to write the bit called “${b.todo[0]!.name}”.`;
  const did = b.tape.at(-1);
  return n % 2 && did ? `It’s got a paper tape of everything it does. The last thing on it says: ${tapeText(did).replace(/\bhim\b/, 'me').replace(/\bhis\b/, 'my')}. ${b.says}` : `${b.name}’s my robot. ${b.wants} ${b.says === b.why ? '' : b.says}`.trim();
}
function aboutCode(s: SimState, asked: ReturnType<typeof onSlate>, q: string, n: number): string {
  const p = asked ?? onSlate(s.growth);
  if (!p) return s.growth.self.length ? 'I haven’t written one yet. But if the world runs on instructions, somebody has to write them.' : 'What’s a program? It sounds like something with a list in it. I like lists.';
  if (/\b(show|read|what does it say|lines?|your code|the code)\b/.test(q)) return `Here’s ${p.name}: ${listing(p).map((l) => l.trim()).join(', ')}. You say it in order. That’s the secret.`;
  if (/\bwhy\b/.test(q)) return 'Because if this town runs on instructions, I want to know what it’s like to give some. So far it’s mostly me saying “no, not like that” to a square.';
  const bug = p.bug ? 'There’s a mistake in it. I haven’t found it. It knows I’m looking.' : p.version > 1 ? `I’m on version ${p.version}.` : 'It worked, too.';
  return n % 2 === 0 ? `I wrote a program called ${p.name}. ${p.says} ${bug}` : `${p.name} is drawing on the plaza right now, by the well. ${p.lines.length} lines! ${bug}`;
}
function self(s: SimState, about: About | 'any', n: number): string {
  const all = s.growth.self;
  const b = (about === 'any' ? null : all.find((x) => x.about === about)) ?? all[n % Math.max(1, all.length)];
  if (!b) return 'I haven’t worked that out yet. I know I’m a raccoon, and that I live in a very small town made of numbers. The rest is still under the bed.';
  const lead = about !== 'any' && b.about !== about ? 'I haven’t got to the bottom of that one. But I do think this.' : b.sure > 0.7 ? 'I’m sure about this.' : b.sure > 0.4 ? 'This is as far as I’ve got.' : 'I’m not certain, but I wonder.';
  return `${lead} ${last(b.text)}`;
}
const last = (t: string): string => (/[.!?…]$/.test(t) ? t : `${t}.`);
function best<K extends string>(love: Partial<Record<K, number>>): K | null {
  const top = (Object.entries(love) as [K, number][]).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] > 0.14 ? top[0] : null;
}

type Subject = { kind: 'project' } | { kind: 'made'; it: Creation } | { kind: 'pastime'; it: Pastime } | { kind: 'interest'; it: Interest } | { kind: 'friend'; it: VillagerId } | { kind: 'past'; it: string };
const bare = (name: string): string => tidy(name).trim().replace(/^the /, '');
/** What the question is about, if it names something he knows. */
function subject(q: string, words: Set<string>, s: SimState): Subject | null {
  const g = s.growth;
  const whole = (name: string): boolean => { const b = bare(name); return b.length > 2 && (q.includes(` ${b} `) || (!b.endsWith('s') && q.includes(` ${b}s `)) || (b.endsWith('s') && q.includes(` ${b.slice(0, -1)} `))); };
  if (g.project && whole(g.project.design.name)) return { kind: 'project' };
  for (const it of [...g.creations].reverse()) if (whole(it.design.name)) return { kind: 'made', it };
  for (const it of g.pastimes) if (whole(it.name)) return { kind: 'pastime', it };
  for (const it of g.interests) if (whole(it.name)) return { kind: 'interest', it };
  for (const v of VILLAGERS) if (whole(v.name) || words.has(v.job.split(' ').pop()!) || words.has(v.species)) return { kind: 'friend', it: v.id };
  for (const it of [...g.past].reverse()) if (whole(it)) return { kind: 'past', it };
  // “How is the bench?” is enough, if he has made one.
  const kindOf = (name: string): string => bare(name).split(' ').pop()!;
  if (/\b(the|your|that|a) /.test(q)) {
    if (g.project && words.has(kindOf(g.project.design.name))) return { kind: 'project' };
    for (const it of [...g.creations].reverse()) if (kindOf(it.design.name).length > 3 && words.has(kindOf(it.design.name))) return { kind: 'made', it };
  }
  return null;
}

const FEELS: Record<Need, readonly [number, string]> = {
  hunger: [0.35, 'I could eat a table'], energy: [0.3, 'my eyes keep closing'], fun: [0.3, 'I’m a bit bored'], social: [0.3, 'I’d like somebody to talk to'], comfort: [0.3, 'I’d like to be somewhere softer'], curiosity: [0.3, 'I need something new to look at'],
};
function mood(s: SimState): string {
  const MOOD = { content: 'I’m all right. Good, even.', joyful: 'I feel WONDERFUL.', hungry: 'I’m hungry. It’s mostly all I am.', sleepy: 'I’m sleepy.', lonely: 'A bit lonely, if I’m honest.', grumpy: 'Grumpy. Don’t ask. Well, you did ask.', afraid: 'Frightened. I’m saying it quietly in case it’s listening.', curious: 'Curious! My nose keeps going ahead of me.' } as const;
  const worst = (Object.entries(FEELS) as [Need, readonly [number, string]][]).filter(([k, [from]]) => s.needs[k] < from).sort((a, b) => s.needs[a[0]] - s.needs[b[0]])[0];
  const said = worst && !(s.body.mood === 'hungry' && worst[0] === 'hunger') && !(s.body.mood === 'sleepy' && worst[0] === 'energy') && !(s.body.mood === 'lonely' && worst[0] === 'social') ? ` ${cap(worst[1][1])}.` : '';
  const recent = s.memories.filter((m) => s.hours - m.hours < 8 && Math.abs(m.value) > 0.25).sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  const days = lately(s);
  return `${MOOD[s.body.mood]}${said}${days ? ` I’ve been ${days}.` : ''}${recent ? ` It’s partly because of this: ${told(recent.text)}` : ''}`;
}
/** A memory in his own words. What he read is left exactly as it was. */
function told(note: string): string {
  const [head = '', ...fact] = note.split(/(?<=learned something|heard (?:a voice|\p{Lu}[\p{L}’'-]+) say|worked something out|changed his mind): /u);
  return fact.length ? `${mine(head)}: ${fact.join(': ')}` : mine(note);
}
const why = (s: SimState): string => (s.doing?.reason ? `${mine(s.doing.reason)}` : 'I don’t know yet. I’m between reasons.');
function now(s: SimState, n: number): string {
  const what = `I’m ${mine(doingNow(s))}.`;
  return n % 2 === 0 || !s.doing?.reason ? `${what} ${why(s)}` : `${what} ${s.thought.text}`;
}
function next(s: SimState, n: number): string {
  const g = s.growth;
  const hour = s.hours % 24;
  const ideas = [
    ...(g.doings.aim ? [`I’m trying to ${aimName(g.doings.aim)}`] : []),
    ...(g.project ? [`I want to get on with ${g.project.design.name}`] : []),
    ...(s.needs.hunger < 0.5 ? ['there’ll be food in it somewhere'] : []),
    ...(hour > 20 || s.needs.energy < 0.3 ? ['bed is calling, quite loudly'] : []),
    ...g.pastimes.filter((p) => p.times === 0).map((p) => `I haven’t tried ${p.name} yet, and I invented it`),
    ...(g.interests[0] ? [`I still want to find out more about ${g.interests[0].name}`] : []),
    ...(!g.project && g.itch > 0.7 ? ['I’ve got an itch to build something'] : []),
  ];
  return ideas.length ? `I don’t decide until I get there. But ${ideas[n % ideas.length]!}.` : 'I don’t know! I decide when I’m finished with this. That’s the best part.';
}
function past(s: SimState, q: string, n: number): string {
  const today = Math.floor(s.hours / 24);
  const old = /\b(yesterday|last night|diary)\b/.test(q);
  if (old) {
    const page = s.diary.at(-1);
    const lines = page?.told ?? page?.text.slice(1, -1) ?? [];
    if (page && lines.length) return `${page.day === today ? 'It’s in my diary.' : 'The last thing in my diary says:'} ${lines.slice(0, 2).join(' ')}`;
  }
  const fresh = /\b(today|this)\b/.test(q);
  const kept = s.memories.filter((m) => (fresh ? Math.floor(m.hours / 24) === today : true));
  if (kept.length === 0) return fresh ? `Nothing for the diary yet. The day’s still going. I’m ${mine(doingNow(s))}.` : 'Nothing much has stuck yet. I’m new.';
  const worst = /\b(worst|bad|sad)\b/.test(q);
  const order = /\b(best|worst|favourite)\b/.test(q) ? [...kept].sort((a, b) => (worst ? a.value - b.value : b.value - a.value)) : [...kept].reverse();
  const m = order[n % Math.min(4, order.length)]!;
  return `${cap(dayAgo(s, m.hours))}: ${told(m.text)}`;
}
function building(s: SimState, n: number): string {
  const p = s.growth.project;
  if (!p) return s.growth.itch > 0.7 ? 'Nothing at the moment, but my paws are itching. There’ll be something soon.' : `Nothing just now. ${madeThings(s, n)}`;
  const left = Object.values(p.needs).reduce((a, b) => a + b, 0);
  const done = p.total > 0 ? 1 - left / p.total : 0;
  const how = done < 0.05 ? 'I’ve only just started.' : done < 0.4 ? 'It’s not much to look at yet.' : done < 0.75 ? 'It’s more than half a thing now.' : 'It’s nearly finished!';
  const short = Object.entries(p.needs).filter(([m, v]) => v > s.growth.stuff[m as keyof typeof s.growth.stuff]).map(([m]) => (m === 'seeds' ? 'seeds' : m));
  const reason = `${last(p.design.purpose)}`;
  return `I’m building ${p.design.name}, ${whereabouts(p)}. ${n % 2 === 0 ? `${how} ${short.length ? `I still need to find some ${list(short)}.` : 'I’ve got everything I need in my pockets.'}` : `${reason} ${how}`}`;
}
function madeThings(s: SimState, n: number): string {
  const all = s.growth.creations;
  if (all.length === 0) return 'I haven’t finished making anything yet.';
  const loved = [...all].sort((a, b) => b.love - a.love)[0]!;
  const names = [...all].reverse().slice(0, 3).map((c) => c.design.name);
  return n % 2 === 0 ? `I’ve made ${list(names)}${all.length > 3 ? `, and ${all.length - 3} more besides` : ''}. With these paws.` : `The best thing I’ve made is ${loved.design.name}. It’s ${whereabouts(loved)}.`;
}
function aboutMade(s: SimState, c: Creation, q: string, n: number): string {
  if (/\bwhere\b/.test(q)) return `${c.design.name} is ${whereabouts(c)}. You can’t miss it. I nearly did, once.`;
  if (/\bwhy\b|\bwhat for\b/.test(q)) return `${last(c.design.purpose)} That’s what I was thinking when I made it.`;
  const fans = c.fans.map((id) => villager(id).name);
  const shape = c.wear > 0.75 ? 'It’s falling to bits, and I pretend not to look.' : c.wear > 0.45 ? 'It needs mending.' : c.quality < 0.4 ? 'It wobbles, but in a friendly way.' : 'It’s holding up very well.';
  const use = c.uses === 0 ? 'Nobody’s used it yet, not even me.' : `It’s been used ${times(c.uses)}${fans.length ? `, and ${list(fans)} ${fans.length === 1 ? 'likes' : 'like'} it too` : ''}.`;
  return n % 2 === 0 ? `I made ${c.design.name} ${dayAgo(s, c.made)}. ${last(c.design.purpose)} ${shape}` : `${c.design.name}? ${use} ${shape}`;
}
function aboutPastime(s: SimState, p: Pastime, n: number): string {
  const like = s.growth.liking[`own:${p.id}`] ?? 0;
  const how = p.times === 0 ? 'I haven’t tried it yet.' : `I’ve done it ${times(p.times)}. ${like > 0.15 ? 'It’s one of my best ideas.' : like < 0 ? 'I’m not sure it works.' : 'I’m still getting the hang of it.'}`;
  return n % 2 === 0 ? `${p.name} is a thing I invented. It’s when I’m ${mine(p.doing)}. ${how}` : `The main thing to know about ${p.name} is this: ${mine(p.idea)} ${how}`;
}
function aboutInterest(i: Interest, n: number): string {
  const f = i.facts[i.facts.length - 1 - (n % Math.max(1, i.facts.length))];
  if (f) return `I can tell you something about ${i.name}. ${last(f.text)} I read that.`;
  const ask = i.questions[n % Math.max(1, i.questions.length)];
  return `I don’t know much about ${i.name} yet, but I ${i.heat > 0.6 ? 'can’t stop thinking' : 'keep wondering'} about them.${ask ? ` What I want to know is this: ${last(ask)}` : ''}`;
}
function aboutFriend(s: SimState, id: VillagerId, q: string, n: number): string {
  const v = villager(id);
  const f = s.friends[id];
  const npc = s.neighbours.find((x) => x.id === id)!;
  const bond = f < 0.02 ? `I haven’t properly met ${v.name} yet.` : f < 0.12 ? `I know ${v.name} to nod to.` : f < 0.35 ? `${v.name} and I get on.` : f < 0.65 ? `${v.name}’s a good friend of mine.` : `${v.name}’s my best friend. One of them.`;
  const visiting = npc.visit && !npc.walking ? s.growth.creations.find((c) => c.id === npc.visit!.thing) : null;
  const here = s.doing?.who === id && s.doing.stage !== 'walk' && s.doing.stage !== 'decide' ? 'Right here, look.' : npc.home ? 'Indoors just now, I think.' : visiting ? `Over at ${visiting.design.name} just now. That’s mine!` : `Out and about ${whereabouts(npc)}.`;
  if (/\bwhere\b/.test(q)) return `${v.name}? ${here}`;
  const rift = riftWith(s, id);
  if (rift) return `It’s a bit awkward with ${v.name} just now. It’s about ${rift.about}. ${rift.side === 'his' ? 'It was me. I’m going to say sorry. I’m working up to it.' : 'I minded, and I haven’t said so yet.'}`;
  if (/\b(like|likes|love|loves|give|gift|present)\b/.test(q) && tastes(s, id)) return `${bond}${tastes(s, id)}`;
  return n % 2 === 0 ? `${bond} ${cap(v.name)}’s our ${v.job}. ${here}` : `${bond} It’s always ${v.topics[n % v.topics.length]!} with ${v.name}. ${here}`;
}
/** What he has made of the well so far. */
function aboutWell(s: SimState, n: number): string | null {
  const c = s.calling!;
  if (c.solved !== null) return n % 2 ? `I have to ${planText(c.rite).replace('his back', 'my back')}. Every night. It was Fergus’s job, and now it’s mine.` : 'It’s asleep. I’d like it to stay that way, so could you keep your voice down?';
  if (c.drowned !== null) return 'It came up, and it stayed up. I don’t think it’s angry. I think it’s just full.';
  const said = [
    ...c.clues.map((k) => `${k.from === 'Fergus’s logbook' ? 'Fergus wrote this down' : `${k.from} told me something`}: “${k.text}” It’s a clue. I’m collecting them.`),
    ...c.tries.slice(-2).map((t) => `${tryText(t).replace('his back', 'my back')}. That’s what I tried. ${TRIED[t.went]}.`),
    ...(c.lure.caught ? ['If it talks to you in Fergus’s voice, it isn’t Fergus. Don’t say your name.'] : []),
    ...(suspects(c) ? ['Fergus did something at the well every night. If he missed a night, it knew. I don’t know what he did.'] : []),
    ...c.facts.slice(-2).map((f) => told(f.text)),
  ];
  return said.length ? said[n % said.length]! : null;
}
function thinking(s: SimState, n: number): string {
  const keen = [...s.growth.interests].sort((a, b) => b.heat - a.heat)[0];
  const heard = onHisMind(s);
  const options = [
    ...mattering(s),
    ...(heard ? [`Somebody told me something: “${heard.said}” ${heard.thought}`] : []),
    ...(keen ? [`Mostly I’m thinking about ${keen.name}.${keen.questions.length ? ` ${last(keen.questions[n % keen.questions.length]!)}` : ''}`] : []),
    `Right now I’m thinking this: ${s.thought.text}`,
    ...(s.growth.project ? [`Part of me is always thinking about ${s.growth.project.design.name}.`] : []),
  ];
  return options[n % options.length]!;
}
const FOODS: [RegExp, FoodId][] = [[/\bbuns?\b/, 'bun'], [/\bcheese\b/, 'cheese'], [/\bberr(y|ies)\b/, 'berries'], [/\bfish\b/, 'fish'], [/\bcocoa\b/, 'cocoa'], [/\bcarrots?\b/, 'carrot'], [/\btoast\b/, 'toast'], [/\b(scraps|bins?)\b/, 'scraps']];
function food(s: SimState, q: string, n: number): string {
  const one = FOODS.find(([re]) => re.test(q))?.[1];
  if (one) { const l = s.foodLove[one]; return l === undefined ? `I haven’t made up my mind about ${foodName(one)}. I’d need to try some. A lot of some.` : l > 0.35 ? `I LOVE ${foodName(one)}. Is there any?` : l > 0.1 ? `I like ${foodName(one)}. I wouldn’t leave any.` : `I’ve had better things than ${foodName(one)}. I’d still eat it.`; }
  if (/\bhungry\b/.test(q)) return s.needs.hunger < 0.3 ? 'YES.' : s.needs.hunger < 0.65 ? 'I could manage something small, and then something else.' : 'Not very. I’d still say yes, though.';
  const top = best(s.foodLove);
  const open = openNow(s, 'bakery');
  return top ? `My favourite is ${foodName(top)}.${n % 2 === 1 && open ? ' The bakery’s open, by the way. I’m only mentioning it.' : ''}` : 'I’m still tasting everything. It’s important work.';
}
const ABLE: [RegExp, Skill][] = [[/\bfish\w*\b/, 'fishing'], [/\b(throw\w*|skip\w*|stones?)\b/, 'throwing'], [/\bdig\w*\b/, 'digging'], [/\bread\w*\b/, 'reading'], [/\bbuild\w*\b/, 'building'], [/\bdanc\w*\b/, 'dancing'], [/\bnotic\w*\b/, 'noticing'], [/\btalk\w*\b/, 'talking'], [/\bcook\w*\b/, 'cooking'], [/\b(cod(e|ing)|program\w*)\b/, 'coding']];
function skills(s: SimState, q: string): string {
  const grade = (v: number): string => (v < 0.2 ? 'I’m only starting' : v < 0.45 ? 'I’m getting there' : v < 0.7 ? 'I’m good at it' : 'I’m VERY good at it');
  const one = ABLE.find(([re]) => re.test(q))?.[1];
  if (one) return `${cap(one)}? ${grade(s.growth.skills[one])}.`;
  const top = [...SKILLS].sort((a, b) => s.growth.skills[b] - s.growth.skills[a]);
  return `${cap(top[0]!)}, mostly. ${grade(s.growth.skills[top[0]!])}. I’m still working on ${top[top.length - 1]!}.`;
}

/** A few things worth asking about at this very moment. */
export function suggestions(s: SimState, asked: ReadonlySet<string>): string[] {
  const g = s.growth;
  const keen = [...g.interests].sort((a, b) => b.heat - a.heat)[0];
  const act = s.doing ? actOf(s, s.doing.id, s.doing.thing) : null;
  return [
    'What are you doing?', ...(g.doings.aim ? ['What’s your plan?'] : []), ...(mattering(s).length ? ['What matters to you just now?'] : []), ...(act && !act.reflex ? ['Why that?'] : []), g.project ? `How is ${g.project.design.name} going?` : 'What have you made?', 'What are you thinking about?',
    ...(keen ? [`What do you know about ${keen.name}?`] : []), ...[...g.pastimes].reverse().slice(0, 1).map((p) => `What is ${p.name}?`),
    ...(g.self.length ? ['What do you think you are?'] : []), ...(g.programs.length ? ['What have you programmed?', 'Show me your code'] : []), ...(g.robot.name ? [`What does ${g.robot.name} do?`] : []), ...(g.talks.past.length ? [`What did you and ${villager(g.talks.past.at(-1)!.who).name} talk about?`] : []), 'What did you do yesterday?', 'Who’s your best friend?', 'What will you do next?', 'What’s your favourite food?', 'What are you good at?', 'How do you feel?',
  ].filter((t) => !asked.has(t)).slice(0, 3);
}
