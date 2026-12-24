import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { STOP_AFTER, type LifeFile } from '../src/timeline';
import { Brain, claude, type Helper } from './brain';
import { connect } from './claude';
import { readIfThere, writeSafely } from './files';
import { askGemini, connectGemini, inTurn, MODEL, modelFrom, reader, type Ask } from './gemini';
import { connectGroq, groq, GROQ_MODEL } from './groq';
import { inbox, type Letter } from './inbox';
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

const git = (...args: string[]): void => { execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'ignore', 'inherit'] }); };
/** Put everything on the branch. Never forced: if somebody else got there first this throws, and whatever needed it doesn't happen. */
const publish = (message: string): void => {
  if (!env.LIFE_BRANCH) return;
  git('add', '-A');
  git('commit', '--quiet', '--allow-empty', '-m', message);
  git('push', '--quiet', 'origin', `HEAD:refs/heads/${env.LIFE_BRANCH}`);
};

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
      ], console.log));
    return new Brain(helper, ledger);
  } catch (e) {
    console.log(`the spending ledger can't be used, so the AI stays off: ${e instanceof Error ? e.message : 'unknown'}`);
    return null;
  }
}
const brain = wake();
// Trouble with the post must never stop his day.
let letters: Letter[] = [];
try { letters = (await post?.letters()) ?? []; } catch (e) { console.log(`the post couldn’t be read (${e instanceof Error ? e.message : 'unknown'})`); }
// A few at a time. The rest stay where they are until the next run.
letters = letters.slice(0, 5);
const words = letters.flatMap(({ id, said }) => { const clean = plain(said, 200); return clean ? [{ id, said: clean }] : []; });
// Whatever an update or a letter knocks out of his future is asked for again below.
const redo: Plan['redo'] = new Set();
// The fast lane: what the owner said is published by itself, before anything slow.
if (letters.length) {
  /** Better his own reading of it now than a cleverer one much later. */
  const soon = <T>(answer: Promise<T>): Promise<T | null> => Promise.race([answer, new Promise<null>((give) => AbortSignal.timeout(60_000).addEventListener('abort', () => give(null)))]);
  file = await plan(file, { rules: __RULES__, now: Date.now(), redo, help: () => null, words, hear: async (sim, said) => (brain ? soon(brain.hear(sim, said)) : null) });
  writeSafely(path, JSON.stringify(file));
  publish('A word for him');
  // Only once it is safely out. A letter that can't be closed is closed next time, and he won't hear it twice.
  for (const { id } of letters) {
    const ok = words.some((w) => w.id === id) && lastLetter(file) >= id;
    try { await post!.done(id, ok ? null : 'Biscuit couldn’t make this one out. Try again in plain words, without links.'); } catch { console.log('a letter couldn’t be closed'); }
  }
  console.log(`${words.length} of ${letters.length} letters on their way to him`);
}
// Timed afresh, so that pages can tell this file is newer than the last one.
let next = await plan(file, { rules: __RULES__, now: Date.now(), redo, help: (sim, again) => brain?.consider(sim, again) ?? null, ...(brain ? { pen: (s, n) => brain.note(s, n) } : {}) });
writeSafely(path, JSON.stringify(next));
const day = Math.floor(next.state.hours / 24) + 1;
publish(`Day ${day}`);
// His diary comes by itself afterwards, so that slow answers above can't use up its time.
if (brain) {
  next = await plan(next, { rules: __RULES__, now: Date.now(), help: () => null, write: (s, days) => brain.pages(s, days) });
  writeSafely(path, JSON.stringify(next));
  publish(`Day ${day}, his diary`);
}
console.log(`day ${day}, ${next.gifts.filter((g) => g.kind !== 'page' && g.kind !== 'note').length} ideas and ${next.gifts.filter((g) => g.kind === 'page').length} diary pages on the way, good for ${STOP_AFTER / 72000} hours`);
