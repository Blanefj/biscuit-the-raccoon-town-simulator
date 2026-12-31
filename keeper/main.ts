import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { STOP_AFTER, TICK_MS, type LifeFile } from '../src/timeline';
import { Brain, claude, type Helper } from './brain';
import { connect } from './claude';
import { readIfThere, writeSafely } from './files';
import { askGemini, connectGemini, inTurn, MODEL, modelFrom, reader, type Ask } from './gemini';
import { connectGroq, groq, GROQ_MODEL } from './groq';
import { inbox, type Letter } from './inbox';
import { writeLabel } from './labels';
import { readPage } from './reading';
import { teachRobot } from './robot';
import { meetFriend, writeBack } from './friend';
import { leaves, SHORT } from '../src/sim/friend';
import { askLocal, clockOf, connectLocal, localUrl, dreamOf, dwellOn, newsFor, talkWith, mull, guess, page, PAGE_SPARE, standIn, wish } from './local';
import { plain } from '../src/sim/crafts';
import { Ledger, limitFor, MOST_PER_DAY } from './ledger';
import { unpack } from './move';
import { firstDay, lastLetter, movedIn, plan, type Plan } from './plan';

// Run about once an hour by .github/workflows/life.yml. LIFE_DIR is a checkout of the branch that holds his life.
const env = process.env;
// Claude is used if there is a key for it. Otherwise Gemini, and Groq when Gemini has no answer.
const key = env.ANTHROPIC_API_KEY?.trim();
// Nothing started from here on, git included, should be able to read it.
delete env.ANTHROPIC_API_KEY;
const googleKey = env.GEMINI_API_KEY?.trim();
delete env.GEMINI_API_KEY;
const groqKey = env.GROQ_API_KEY?.trim();
delete env.GROQ_API_KEY;
const post = env.LETTERS_TOKEN && env.GITHUB_REPOSITORY && Number(env.GITHUB_REPOSITORY_OWNER_ID) > 0
  ? inbox({ repo: env.GITHUB_REPOSITORY, ownerId: Number(env.GITHUB_REPOSITORY_OWNER_ID), token: env.LETTERS_TOKEN }) : null;
delete env.LETTERS_TOKEN;
const pasted = env.SAVED_BISCUIT?.replace(/\s/g, '') ?? '';
delete env.SAVED_BISCUIT;
const dir = resolve(env.LIFE_DIR ?? 'data');
mkdirSync(dir, { recursive: true });
const now = Date.now();
/**
 * The longest he may spend on his choices in one run. GitHub’s timer often forgets him for five to seven hours, so each
 * time he is woken he thinks far enough ahead to last. He stops sooner if he has caught up with himself.
 */
const THINKING_MS = Math.min(300, Number(env.THINK_MINUTES) || 120) * 60_000;
/** On a machine that has just spent minutes fetching his mind, he stays when he has caught up with himself, and looks again a little later. */
const STAY_MS = env.STAY ? 5 * 60_000 : 0;

const git = (...args: string[]): void => { execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'ignore', 'inherit'] }); };
/** Put everything on the branch. Never forced: if somebody else got there first this throws, and whatever needed it doesn't happen. */
const publish = (message: string): void => {
  if (!env.LIFE_BRANCH) return;
  git('add', '-A');
  git('commit', '--quiet', '--allow-empty', '-m', message);
  try { git('push', '--quiet', 'origin', `HEAD:refs/heads/${env.LIFE_BRANCH}`); } catch (e) {
    // The stand-in simply leaves it to them.
    if (!env.STAY) throw e;
    console.log('somebody else has him now, so this run stops here');
    process.exit(0);
  }
};
/**
 * GitHub saves him every few minutes while it stands in for the computer at home, which could go on losing that race. So
 * the one at home says it is back before it starts to think, and the stand-in stops at its next save.
 */
const comeHome = (): void => {
  const me = env.GIT_AUTHOR_NAME;
  if (!env.LIFE_BRANCH || env.STAY || !me) return;
  if (execFileSync('git', ['-C', dir, 'log', '-1', '--format=%an'], { encoding: 'utf8' }).trim() !== me) publish('Home again');
};

/** Whether the town has been changed since this run began. Then whoever is waiting to run knows better than this one. */
const outdated = (): boolean => {
  if (!env.LIFE_BRANCH || !env.GITHUB_SHA || !env.GITHUB_REF_NAME) return false;
  try {
    const sha = execFileSync('git', ['-C', dir, 'ls-remote', 'origin', `refs/heads/${env.GITHUB_REF_NAME}`], { encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'ignore'] }).slice(0, 40);
    return /^[0-9a-f]{40}$/.test(sha) && sha !== env.GITHUB_SHA;
  } catch { return false; }
};

comeHome();
const path = join(dir, 'life.json');
const text = readIfThere(path);
let file: LifeFile;
if (text === null) { file = firstDay(now); console.log('a first day in Mossbell'); } else {
  // Damaged or unfamiliar? Stop here. Starting again would write over him.
  file = JSON.parse(text) as LifeFile;
  if (file.v !== 3 || file.state?.version !== 1 || !Number.isInteger(file.n) || !Number.isFinite(file.start) || !Array.isArray(file.gifts)) throw new Error('life.json can’t be read. Nothing was changed.');
}

if (pasted) {
  if (file.movedIn) throw new Error('A saved Biscuit has already moved in. Nothing was changed.');
  let raw: unknown = null;
  try { raw = JSON.parse(gunzipSync(Buffer.from(pasted, 'base64'), { maxOutputLength: 3_000_000 }).toString('utf8')); } catch { /* not a life */ }
  const kept = unpack(raw, now);
  if (!kept) throw new Error('That doesn’t look like a saved Biscuit. Copy him again and paste the whole thing. Nothing was changed.');
  if (text !== null) writeSafely(join(dir, 'life-before-move.json'), text);
  file = movedIn(kept, now);
  console.log(`moved in, on day ${Math.floor(file.state.hours / 24) + 1}`);
}

// His own mind, if it is up.
const url = localUrl(env.LOCAL_MIND);
delete env.LOCAL_MIND;
/** How many minutes of choices he has in hand. */
const spare = (): number => (file.start + file.gifts.reduce((m, g) => (g.kind === 'choice' ? Math.max(m, g.n) : m), 0) * TICK_MS - Date.now()) / 60_000;
/** Without a key, or if the money can't be tracked, he manages on his own ideas. */
function wake(): Brain | null {
  const book = join(dir, 'ledger.json');
  // A life with no ledger means the record was lost, so treat today's money as gone.
  if (text !== null && readIfThere(book) === null) writeSafely(book, JSON.stringify({ day: new Date(now).toISOString().slice(0, 10), spent: MOST_PER_DAY, byKind: {}, last: {}, calls: 0 }));
  try {
    const ledger = new Ledger(book, limitFor(!!key, env.DAILY_LIMIT));
    if (!key && !googleKey && !groqKey) { console.log('no API key: he thinks for himself'); return null; }
    const model = googleKey ? modelFrom(env.GEMINI_MODEL, console.log) : MODEL;
    console.log(`AI on (${key ? 'Claude' : [googleKey && model, groqKey && GROQ_MODEL].filter(Boolean).join(', then ')}), ${ledger.sofar}`);
    // This machine is thrown away afterwards, so the money must be on the branch before it is spent.
    const first = <B, R>(call: (body: B) => Promise<R>) => (body: B): Promise<R> => { publish('Set money aside'); return call(body); };
    const helper: Helper = key
      ? claude(first(connect(key)), ledger, (env.SEARCH_DOMAINS ?? '').split(',').map((d) => d.trim()).filter(Boolean))
      : reader(inTurn([
        ...(googleKey ? [['Gemini', askGemini(first(connectGemini(googleKey, model, console.log)), ledger)] as [string, Ask]] : []),
        ...(groqKey ? [['Groq', groq(first(connectGroq(groqKey)), ledger)] as [string, Ask]] : []),
        ...(url ? [['His own mind', standIn(askLocal(connectLocal(url)), ledger, spare)] as [string, Ask]] : []),
      ], console.log));
    return new Brain(helper, ledger);
  } catch (e) {
    console.log(`the spending ledger can't be used, so the AI stays off: ${e instanceof Error ? e.message : 'unknown'}`);
    return null;
  }
}
const brain = wake();
// Whatever an update or a letter knocks out of his future is asked for again below.
const redo: Plan['redo'] = new Set();
/** The fast lane: what the owner said is published by itself, before anything slow. */
async function openPost(): Promise<void> {
  // Trouble with the post must never stop his day.
  let letters: Letter[] = [];
  try { letters = (await post?.letters()) ?? []; } catch (e) { console.log(`the post couldn’t be read (${e instanceof Error ? e.message : 'unknown'})`); }
  // A few at a time. The rest stay where they are until the next time he looks.
  letters = letters.slice(0, 5);
  if (!letters.length) return;
  const words = letters.flatMap(({ id, said }) => {
    // A long one goes on his doorstep, and only if he could read every word of it.
    if (said.replace(/\s+/g, ' ').trim().length > SHORT) { const lines = leaves(said); return lines ? [{ id, said: lines[0]!, lines }] : []; }
    const clean = plain(said, SHORT);
    return clean ? [{ id, said: clean }] : [];
  });
  /** Better his own reading of it now than a cleverer one much later. */
  const soon = <T>(answer: Promise<T>): Promise<T | null> => Promise.race([answer, new Promise<null>((give) => AbortSignal.timeout(60_000).addEventListener('abort', () => give(null)))]);
  file = await plan(file, { rules: __RULES__, now: Date.now(), redo, help: () => null, words, hear: async (sim, said) => (brain ? soon(brain.hear(sim, said)) : null) });
  writeSafely(path, JSON.stringify(file));
  publish('A word for him');
  // Only once it is safely out. A letter that can't be closed is closed next time, and he won't hear it twice.
  for (const { id } of letters) {
    const ok = words.some((w) => w.id === id) && lastLetter(file) >= id;
    try { await post!.done(id, ok ? null : 'Biscuit couldn’t make this one out. Try again in plain words, without links, and no longer than a page (1,600 letters).'); } catch { console.log('a letter couldn’t be closed'); }
  }
  console.log(`${words.length} of ${letters.length} letters on their way to him`);
}
const save = (why: string): void => { writeSafely(path, JSON.stringify(file)); publish(why); };
const day = (): number => Math.floor(file.state.hours / 24) + 1;
/** His diary is his own, so nobody outside is asked to go over tonight’s page. */
const help: Plan['help'] = (sim, again) => (sim.state.growth.want?.kind === 'reflect' ? null : brain?.consider(sim, again) ?? null);
await openPost();
/** Whatever he is wishing for goes up where the owner can see it, once it has really happened. Comes back with the number of one that has been settled. */
async function pinWish(): Promise<number | undefined> {
  const open = file.state.growth?.wishes?.open;
  if (!open || !post) return undefined;
  try {
    const now = await post.wish(open);
    console.log(`his wish (${open.about}) is ${now}`);
    return now === 'settled' ? open.id : undefined;
  } catch (e) { console.log(`his wish couldn’t be pinned up (${e instanceof Error ? e.message : 'unknown'})`); return undefined; }
}
let settled = await pinWish();

// His own mind makes his choices in stretches, and between them he sees to the post.
if (url) {
  const ask = askLocal(connectLocal(url));
  let looked = Date.now();
  /** Pages that wouldn’t come right, so that he doesn’t spend all night on one. */
  const spoilt = new Map<number, number>();
  let written = false;
  let made = 0;
  /** One page a round, for tonight, a night to come or one just gone. His own mind always writes them, as long as he is keeping up with himself. Without choices, the days ahead aren’t the ones he will have. */
  const write: Plan['write'] = async (s, days) => {
    const p = made && !written && spare() >= PAGE_SPARE ? days.find((d) => d.day > day() - 3 && (spoilt.get(d.day) ?? 0) < 2) : undefined;
    if (!p) return new Map();
    written = true;
    const lines = await page(ask, s, p).catch(() => null);
    if (!lines) spoilt.set(p.day, (spoilt.get(p.day) ?? 0) + 1);
    console.log(`  his page for day ${p.day}: ${lines ? `“${lines.join(' / ')}”` : 'not good enough'}`);
    return new Map(lines ? [[p.day, lines]] : []);
  };
  /** A note to whoever writes to him is his own to word. Two tries, and then somebody else may help. */
  const tried = new Map<number, number>();
  const back: Plan['pen'] = async (s, n) => {
    const goes = tried.get(n.hours) ?? 0;
    if (!n.friend || goes > 1 || !made || spare() < PAGE_SPARE) return null;
    tried.set(n.hours, goes + 1);
    const words = await writeBack(ask, s, n).catch(() => null);
    console.log(`  his note to ${n.friend.name}: ${words ? `“${words}”` : 'not good enough'}`);
    return words;
  };
  for (const began = Date.now(); Date.now() - began < THINKING_MS;) {
    made = 0;
    written = false;
    let swayed = 0;
    const from = Date.now();
    file = await plan(file, { rules: __RULES__, now: Date.now(), redo, help, settled, write, writingAhead: 0, pen: back, meeting: async (s, now) => { const a = await meetFriend(ask, s, now); console.log(a ? `  ${clockOf(s.hours)} took in ${now.post === null ? 'what they said' : 'the letter'}: “${a.made}” (${a.felt}) … ${a.picture ?? ''} … ${a.ask ?? ''}` : `  ${clockOf(s.hours)} couldn’t say what he made of it`); return a; }, teaching: async (s, now) => { const from = Date.now(); const a = await teachRobot(ask, s, now); console.log(`  ${clockOf(s.hours)} his robot, ${now.is}${now.piece ? ` “${now.piece.name}”` : ''}: ${a ? (a.is === 'purpose' ? `${a.name}. ${a.wants}` : a.is === 'piece' ? a.lines.join('; ') : `${a.verdict}. ${a.says}`) : 'he couldn’t think of anything that would work'} in ${Math.round((Date.now() - from) / 1000)} seconds`); return a; }, dreaming: async (s, d) => { const a = await dreamOf(ask, s, d); if (a) console.log(`  ${clockOf(s.hours)} woke up: “${a}”`); return a; }, talking: async (s, t) => { const from = Date.now(); const a = await talkWith(ask, s, t); console.log(a ? `  ${clockOf(s.hours)} talked with ${t.who} about ${t.about}: “${a.lines.join(' / ')}” (${a.left}: ${a.kept}) in ${Math.round((Date.now() - from) / 1000)} seconds` : `  ${clockOf(s.hours)} no words for a talk with ${t.who} about ${t.about}`); return a; }, reading: async (s, p) => { const from = Date.now(); const a = await readPage(ask, s, p); console.log(a ? `  ${clockOf(s.hours)} read ${p.book} ${p.part + 1}, “${a.name}”: “${a.made}” (${a.felt}${a.whole ? `, all of it: ${a.whole}` : ''}${a.belief ? `, believes: ${a.belief}` : ''}${a.then ? `, then ${a.then}` : ''}) in ${Math.round((Date.now() - from) / 1000)} seconds` : `  ${clockOf(s.hours)} made nothing of ${p.book} ${p.part + 1}`); return a; }, labelling: async (s, x) => { const a = await writeLabel(ask, s, x); console.log(a ? `  ${clockOf(s.hours)} labelled ${x.thing} (${a.fate}): “${a.words}”` : `  ${clockOf(s.hours)} no label for ${x.thing}`); return a; }, dwelling: async (s, m) => { const a = await dwellOn(ask, s, m); if (a) console.log(`  ${clockOf(s.hours)} about ${m.about}: “${a.words}” (${a.lean}${a.peace ? ', at peace' : ''})`); return a; }, visiting: async (s) => { const a = await newsFor(ask, s); if (a) console.log(`  ${clockOf(s.hours)} told Fergus “${a.join(' / ')}”`); return a; }, wishing: async (s, w) => { const a = await wish(ask, s, w); if (a) console.log(`  ${clockOf(s.hours)} wishes “${a}”`); return a; }, guess: async (s, p) => { const a = await guess(ask, s, p); if (a) console.log(`  ${clockOf(s.hours)} wonders ${a.key}, thinks ${a.yes ? 'yes' : 'no'} “${a.why}”`); return a; }, mull: async (s, c) => { const a = await mull(ask, s, c).catch((e: unknown) => { console.log(`his mind couldn’t be reached (${e instanceof Error ? `${e.message}${e.cause instanceof Error ? `, ${e.cause.message}` : ''}` : 'unknown'})`); throw e; }); if (a) { made++; const did = c.could.find((x) => x.key === a.key)!; if (did !== c.could[c.usual]) swayed++; console.log(`  ${clockOf(s.hours)} ${did.label}${did === c.could[c.usual] ? '' : ` (not ${c.could[c.usual]!.label})`} “${a.thought}”${a.musing ? ` … ${a.musing}` : ''}`); } return a; } });
    save(`Day ${day()}, thinking`);
    console.log(`his mind made ${made} choices, ${swayed} against the usual, in ${Math.round((Date.now() - from) / 1000)} seconds`);
    // Nothing to do, or nobody to ask. There is no use staying on without a mind.
    if (!made && !(STAY_MS && (await fetch(new URL('/health', url), { signal: AbortSignal.timeout(20_000) }).then((r) => r.ok, () => false)))) break;
    if (outdated()) { console.log('the town has changed, so the next run takes over'); process.exit(0); }
    await openPost();
    // A wish can be settled at any time, and he can come up with another.
    if (Date.now() - looked > 10 * 60_000) { looked = Date.now(); settled = await pinWish(); }
    if (!made) await new Promise((r) => setTimeout(r, STAY_MS));
  }
}
// Timed afresh, so that pages can tell this file is newer than the last one.
file = await plan(file, { rules: __RULES__, now: Date.now(), redo, settled, help: url ? () => null : help, ...(brain ? { pen: (s, n) => brain.note(s, n) } : {}) });
save(`Day ${day()}`);
const coming = (kind: string): number => file.gifts.filter((g) => g.n > file.n && g.kind === kind).length;
console.log(`day ${day()}, ${coming('choice')} choices, ${file.gifts.filter((g) => !['page', 'note', 'choice'].includes(g.kind)).length} ideas and ${coming('page')} diary pages on the way, good for ${STOP_AFTER / 72000} hours`);
