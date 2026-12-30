/**
 * What his life is about just now. Moods pass in a day or two and most memories are small, but a few things stay the
 * thing he comes back to: somebody missing, a job that has fallen to him, a night he can't forget. Each one starts with
 * something that really happened, and is there for exactly as long as it is so, or until it fades. What he makes of it
 * is for his own mind to say, and to say again differently as the days go by. It leans on what he does. It never decides.
 */
import { phaseOf } from './calling';
import { plain } from './crafts';
import { pow } from './exact';
import { begun, type Mark } from './growth';
import { rifts, warm } from './heart';
import { called } from './friend';
import { settleIn } from './keeps';
import { stageOf } from './loss';
import type { Rng } from './rng';
import { QUIET } from './self';
import type { SimState } from './state';
import { villager, townsfolk, type VillagerId } from './villagers';

export type Kind = 'missing' | 'gone' | 'nearly' | 'home' | 'keeping' | 'well' | 'grief' | 'rift' | 'apart' | 'building' | 'low' | 'wish' | 'friend';
/** What he might feel like doing about it. */
export type Lean = 'near' | 'tell' | 'quiet' | 'busy' | 'fergus' | 'on';
export interface Matter {
  key: string; kind: Kind; who: VillagerId | null;
  /** What happened, as somebody else would put it, and a few words for it that would do for either of them. */
  what: string; about: string;
  since: number; weight: number;
  /** What he has made of it, oldest first. The last is how it is with him now. */
  said: { text: string; hours: number }[];
  lean: Lean | null; told: VillagerId[];
  /** Something has happened to it, so it is time to think about it again. */
  stirred: boolean;
  /** He has come to terms with it. */
  peace: boolean;
}
export interface Story { on: Matter[]; /** What he has been asked to put into words. */ open: { id: number; key: string; at: number } | null; next: number; /** What it was, and how he left it. */ past: { key: string; text: string; since: number; ended: number }[] }
export const newStory = (): Story => ({ on: [], open: null, next: 1, past: [] });

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const DAY = 24;
/** How much he can have at the front of his mind at once. */
const FRONT = 2;
/** Less than this and it isn't what his life is about. */
const COUNTS = 0.3;
const FADES = 0.2;
/** What it takes for something he had got over to matter again. */
const COMES_BACK = 0.55;
/** How long he leaves it before he looks at it again, and how long he waits for the words. */
const AGAIN = 60;
const WAITS = 5;
const half = (hours: number, days: number): number => pow(0.5, Math.max(0, hours) / (days * DAY));

type Reason = Pick<Matter, 'key' | 'kind' | 'who' | 'what' | 'about' | 'since' | 'weight'>;
/** Everything that is really so, and how much it matters. */
function reasons(s: SimState): Reason[] {
  const out: Reason[] = [];
  const add = (kind: Kind, who: VillagerId | null, since: number, weight: number, about: string, what: string, tag = ''): void => { out.push({ key: `${kind}:${who ?? tag}`, kind, who, since, weight, about, what }); };
  const { growth: g, calling: c, lost: l } = s;
  if (c) {
    for (const t of c.taken) if (t.known) {
      const n = villager(t.who).name;
      if (c.drowned === null) add('missing', t.who, t.hours, 1, `${n} being missing`, `${n} is missing. The well took ${n} in the night.`);
      else add('gone', t.who, c.drowned, 0.45 + 0.5 * half(s.hours - c.drowned, 14), `losing ${n}`, `${n} was taken by the well and will never come back.`);
    }
    // The last of them, if it came for the same one twice.
    for (const h of c.held.filter((x, i) => !c.held.some((y, j) => j > i && y.who === x.who))) {
      const n = villager(h.who).name;
      add('nearly', h.who, h.hours, 0.9 * half(s.hours - h.hours, 14), `the night the water nearly took ${n}`, `The water tried to take ${n}, and Biscuit held on and pulled ${n} back.`);
    }
    if (c.solved !== null && c.drowned === null) {
      for (const who of c.back) {
        const n = villager(who).name;
        const at = Math.max(c.solved, ...c.facts.filter((f) => f.text.includes(`${n} came back`)).map((f) => f.hours));
        if (!c.taken.some((t) => t.who === who)) add('home', who, at, 0.85 * half(s.hours - at, 5), `${n} coming home`, `${n} was taken by the well, and Biscuit got ${n} back.`);
      }
      add('keeping', null, c.solved, clamp(0.15 + 0.65 * half(s.hours - c.solved, 12) + (c.wake > 0.12 ? 0.45 : 0)), 'looking after the well', 'Fergus used to keep the well asleep every night. Now it is Biscuit’s job, every single night, and if he stops it wakes up.');
    } else if (c.drowned === null && (phaseOf(c) === 'calling' || phaseOf(c) === 'taking')) add('well', null, c.facts[0]?.hours ?? c.since, 0.35 + 0.5 * c.wake, 'what is happening at the well', 'Something is wrong with the well. It is getting worse, and Biscuit doesn’t know how to stop it.');
  }
  if (l && stageOf(l, 'biscuit') === 4) {
    const n = villager(l.who).name;
    const shaken = s.hours - (c?.last.stone ?? -999) < DAY * 3 ? 0.35 : 0;
    add('grief', l.who, l.since, 0.22 + 0.7 * half(s.hours - l.since, 12) + shaken, `missing ${n}`, `${n} died, and Biscuit goes and sits by the grave.${shaken ? ' Somebody or something pushed the gravestone over.' : ''}`);
  }
  for (const r of rifts(s)) add('rift', r.who, r.rift.at, 0.7, `falling out with ${r.name}`, r.rift.side === 'his' ? `Biscuit upset ${r.name}. It was about ${r.rift.about}, and he hasn’t made it up yet.` : `Biscuit minded about ${r.rift.about}, and ${r.name} doesn’t know.`);
  for (const v of townsfolk(s)) {
    const seen = g.heart.seen[v.id];
    if (v.id !== l?.who && seen !== undefined && s.friends[v.id] > 0.6 && s.hours - seen > DAY * 3 && !c?.taken.some((t) => t.who === v.id)) add('apart', v.id, seen, 0.36, `not having seen ${v.name}`, `Biscuit hasn’t had a proper talk with ${v.name} for days, and they are good friends.`);
  }
  if (g.project) add('building', null, g.project.began, 0.34, g.project.design.name, begun(g.project) ? `Biscuit is building something he thought of himself, called ${g.project.design.name}. It isn’t finished, so nobody has used it yet.` : `Biscuit wants to build something he thought of himself, called ${g.project.design.name}. He hasn’t started it yet, so there is nothing to see or to use.`, g.project.design.name);
  if (g.heart.tide < -0.38) add('low', null, g.story.on.find((m) => m.kind === 'low')?.since ?? s.hours, 0.4, 'feeling low', 'Biscuit has been feeling low for days.');
  const post = g.friend.post.filter((p) => p.read !== null).at(-1);
  if (post) add('friend', null, post.read!, 0.85 * half(s.hours - post.read!, 6), `${called(s)}’s letter`, `${g.friend.name ? `Somebody outside Mossbell called ${g.friend.name}` : 'Somebody outside Mossbell'} wrote Biscuit a real letter. They are the voice he hears now and then. He has never seen them, and he can’t go where they are.`);
  const w = g.wishes.open;
  if (w && s.hours - w.at < DAY * 8) add('wish', null, w.at, 0.32, w.about, `Biscuit made a wish: ${w.said}`, String(w.id));
  return out;
}

/** What is at the front of his mind, the heaviest first. Whatever is there already is harder to push out. */
export function front(s: SimState): Matter[] {
  if (s.me) return [];
  return [...s.growth.story.on].filter((m) => m.weight >= COUNTS).sort((a, b) => b.weight + (b.said.length ? 0.08 : 0) - a.weight - (a.said.length ? 0.08 : 0)).slice(0, FRONT);
}
/** How it is with him now, in his own words. */
export const mattering = (s: SimState): string[] => front(s).flatMap((m) => m.said.at(-1)?.text ?? []);

/** What he might do about it, in words that somebody else could choose between. */
export function leansFor(s: SimState, m: Matter): { lean: Lean; label: string }[] {
  const out: { lean: Lean; label: string }[] = [];
  const other = townsfolk(s).some((v) => canTell(s, m, v.id));
  if (m.who && ['nearly', 'home', 'rift', 'apart'].includes(m.kind)) out.push({ lean: 'near', label: `spend time with ${villager(m.who).name}` });
  if (other) out.push({ lean: 'tell', label: 'tell a friend about it' });
  out.push({ lean: 'quiet', label: 'sit somewhere quiet and think' }, { lean: 'busy', label: 'keep his paws busy' });
  if (s.lost?.grave && stageOf(s.lost, 'biscuit') === 4) out.push({ lean: 'fergus', label: 'go and tell Fergus' });
  out.push({ lean: 'on', label: 'nothing, just carry on' });
  return out;
}
export const canTell = (s: SimState, m: Matter, who: VillagerId): boolean => who !== m.who && who !== s.lost?.who && !m.told.includes(who) && s.friends[who] > 0.45 && !s.calling?.taken.some((t) => t.who === who) && !s.growth.heart.rifts[who];
const BUSY = new Set(['build', 'gather', 'code', 'kite', 'wheel', 'stitch', 'guide', 'pastry', 'tend', 'feed', 'knead', 'loaf', 'snowman', 'bugs', 'comb', 'fossick', 'donate', 'furnish', 'listen', 'trade', 'contest', 'feast', 'arrange', 'dairy', 'plan', 'mend', 'tidy']);
/** How much it draws him towards doing this. */
export function drawn(s: SimState, act: string, who: VillagerId | null): { by: number; why: string } | null {
  for (const m of front(s)) {
    const yes = m.lean === 'near' ? act === 'chat' && who === m.who : m.lean === 'tell' ? act === 'chat' && !!who && canTell(s, m, who)
      : m.lean === 'quiet' ? QUIET.includes(act) : m.lean === 'busy' ? BUSY.has(act) : m.lean === 'fergus' && act === 'lookin';
    if (yes) return { by: 1 + 0.7 * m.weight, why: `${m.about} is still on his mind` };
  }
  return null;
}

/** What he comes up with by himself, when there is nobody to ask. The last of each does for as long as it lasts. */
const ALONE: Record<Kind, readonly [string, ...string[]]> = {
  missing: ['{n} is gone, and I’m still having lunch. That doesn’t seem right.', 'I keep saving things up to tell {n}.', 'I don’t want to get used to {n} not being here.'],
  gone: ['I keep thinking I’ll see {n} coming round the corner.', 'I wasn’t quick enough. I know that. I still say sorry.', 'I look after what {n} liked. It’s something to do about it.'],
  nearly: ['I keep feeling that sleeve in my paw. What if I’d stayed in bed?', '{n} doesn’t remember any of it. I remember enough for two.', 'I still count everybody at the end of the day. Nobody knows I do it.'],
  home: ['{n} is home. I keep going to check.', 'I thought I’d stop being worried once {n} was back. It takes longer than that.', '{n} being here is just ordinary now. I like ordinary.'],
  keeping: ['It’s my job now. I don’t know if I’m the right raccoon for it.', 'Fergus did this every night and never said. I think I know why, now.', 'I’m tired, and I go anyway. I didn’t know I was somebody who did that.', 'It’s part of the day now, like supper. I’d still like somebody to ask me about it.'],
  well: ['Something’s wrong at the well and I seem to be the one who’s noticed.', 'I don’t want it to be up to me. I think it might be up to me.'],
  grief: ['I still save things up to tell Fergus.', 'There’s a lot I didn’t ask him. I thought there was time.', 'It doesn’t hurt all day now. I felt bad about that, and then I didn’t.'],
  rift: ['I keep having the talk with {n} in my head. I’m very good at it in my head.', 'It’s silly that it’s still like this with {n}. I don’t know who goes first.'],
  apart: ['I haven’t seen {n} for ages. I hope I’m not being missed. I hope I am, a bit.', 'I ought to go and find {n}.'],
  building: ['I want to finish this one. I start a lot of things.', 'I think about how it’ll look when it’s done, and then I have to go and do it.'],
  low: ['Everything’s a bit heavy. I don’t know who put the weight in.', 'I’m still a bit low. I’m going about with it.'],
  friend: ['Somebody out there knows what I had for lunch. I don’t mind. I’d like to know what they had.', 'I keep wondering where they were sitting when they wrote it.', 'It’s nice having somebody I can’t see. I check less often now whether they’re there.'],
  wish: ['I’d like to be good at something nobody showed me.', 'I still want to. Wanting it is quite nice by itself.'],
};
function alone(m: Matter): string {
  const all = ALONE[m.kind];
  return all[Math.min(m.said.length, all.length - 1)]!.replaceAll('{n}', m.who ? villager(m.who).name : '');
}
const put = (s: SimState, m: Matter, text: string): void => { if (m.said.at(-1)?.text !== text) m.said = [...m.said, { text, hours: s.hours }].slice(-4); else m.said.at(-1)!.hours = s.hours; m.stirred = false; };

/** Whether it is something he could have said about it. */
export const heartfelt = (raw: unknown): raw is string => typeof raw === 'string' && plain(raw, 140) === raw && raw.length >= 12 && /[.!?]$/.test(raw) && !/[@/]/.test(raw);
/** His mind has put it into words. */
export function tellStory(s: SimState, id: unknown, words: unknown, lean: unknown, peace: unknown): boolean {
  const g = s.growth.story;
  const m = g.open && g.open.id === id ? g.on.find((x) => x.key === g.open!.key) : undefined;
  if (!m || !heartfelt(words) || m.said.some((x) => x.text === words)) return false;
  put(s, m, words);
  m.lean = leansFor(s, m).find((x) => x.lean === lean)?.lean ?? null;
  // Nobody makes their peace with something that is still going on.
  if (peace === true && (m.kind === 'nearly' || m.kind === 'home' || m.kind === 'grief') && m.said.length >= 3) m.peace = true;
  g.open = null;
  return true;
}

/** A friend is a good place to put it. Returns whether that is what they talked about. */
export function confide(s: SimState, r: Rng, who: VillagerId, mark: Mark, think: (line: string) => void): boolean {
  const m = front(s).find((x) => x.said.length && x.kind !== 'building' && x.kind !== 'wish' && x.kind !== 'low' && canTell(s, x, who));
  if (!m || r.next() >= (m.lean === 'tell' ? 0.75 : 0.12)) return false;
  const n = villager(who).name;
  m.told.push(who);
  m.stirred = true;
  if (m.lean === 'tell') m.lean = null;
  warm(s, who, 0.06);
  const all = [
    `I told ${n} about ${m.about}. I hadn’t planned to. ${n} listened to the whole of it and didn’t eat anything until I’d finished.`,
    `${n} asked what I was thinking about, so I said. It was ${m.about}. It sounded different out loud.`,
    `I talked to ${n} about ${m.about}. ${n} didn’t know what to say, and said so. That was the best thing anybody could have said.`,
  ];
  mark('aimed', all[Math.floor(r.next() * all.length)]!, `He told ${n} about ${m.about}.`, 0.4);
  think(`I told ${n}. I’m glad I told ${n}.`);
  return true;
}

/** Once an hour: what is so, what has faded, and whether there is something to put into words. */
export function dwell(s: SimState, mark: Mark): void {
  if (s.me) return;
  const g = s.growth.story;
  const now = reasons(s);
  for (const r of now) {
    const m = g.on.find((x) => x.key === r.key);
    const weight = clamp(r.weight);
    if (m) {
      // It has got worse, or come round again.
      if (r.since !== m.since || weight > m.weight + 0.2) { m.stirred = true; m.peace = false; if (r.since !== m.since) m.told = []; }
      Object.assign(m, { ...r, weight: m.peace ? weight * 0.5 : weight });
    } else if (weight >= COUNTS && !(weight < COMES_BACK && g.past.some((p) => p.key === r.key && p.since === r.since))) g.on.push({ ...r, weight, said: [], lean: null, told: [], stirred: true, peace: false });
  }
  for (const m of [...g.on]) {
    const real = now.some((r) => r.key === m.key);
    if (real && m.weight >= FADES) continue;
    g.on.splice(g.on.indexOf(m), 1);
    if (g.open?.key === m.key) g.open = null;
    const last = m.said.at(-1);
    if (!last) continue;
    g.past = [...g.past, { key: m.key, text: last.text, since: m.since, ended: s.hours }].slice(-12);
    if (!real) continue;
    // It wore away by itself, which he only notices afterwards. How he left it is worth keeping.
    settleIn(s, last.text, m.since, m.who, m.kind === 'home' ? 0.5 : 0);
    if (m.kind === 'nearly' || m.kind === 'gone') mark('aimed', `I noticed that I hadn’t thought about ${m.about} all day. Then I did. It was still there, only smaller.`, `He noticed that ${m.about} doesn’t weigh on him as it did.`, 0.25);
  }
  if (g.open && s.hours - g.open.at > WAITS) {
    const m = g.on.find((x) => x.key === g.open!.key);
    if (m) put(s, m, alone(m));
    g.open = null;
  }
  if (g.open || s.body.pose === 'sleep') return;
  const due = front(s).find((m) => m.stirred || s.hours - (m.said.at(-1)?.hours ?? -Infinity) > AGAIN);
  if (due) g.open = { id: g.next++, key: due.key, at: s.hours };
}
