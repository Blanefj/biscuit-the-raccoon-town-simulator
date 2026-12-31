import { ALL_WHENS, BOT_PLACES, BOT_THINGS, BOXES, MOST_LINES, partText, SO, SOUNDS, WHOM, type When } from '../src/sim/bot';
import { botName, checkAnswer, tapeText, type Asking, type Reply } from '../src/sim/robot';
import type { SimState } from '../src/sim/state';
import { mindOf, whole, type askLocal } from './local';

const data = (x: unknown): string => `<data>${JSON.stringify(x).replaceAll('<', '\\u003c')}</data>`;
/** A sentence that ran out of room is no use to him, so it isn't one. */
const tidy = (x: unknown, max: number): unknown => (typeof x === 'string' ? whole(x.replace(/^[“"]|[”"]$/g, '').replace(/'/g, '’'), max) : x);

/** What it can do, told as he found it out from the paper roll. */
const CAN: readonly string[] = [
  `walk to anywhere he knows (${BOT_PLACES.join(', ')})`, 'follow somebody about, or keep them company (him, Marnie, Otto, Wren or Tam)', `look for one small thing (${BOT_THINGS.join(', ')}, and nothing else) and pick it up`, 'take that to somebody, or leave it somewhere for them to find',
  'dance, march about, or stand and wait', 'turn its light on and off', 'say hello, beep, play its one tune, sound an alarm, or make a sad noise', 'count things and remember a number', 'put flour in his sourdough jar',
];
/** In a different order each time, and all as plainly as each other, so that he isn't nudged towards any one of them. */
const able = (id: number): string => { const k = (id * 4) % CAN.length; return `It is as high as his knee, with one claw. It can ${[...CAN.slice(k), ...CAN.slice(0, k)].join('; ')}. It can tell who is near it, day from night, rain from dry, whether its claw is full, whether that jar needs flour, and whether it is running down. It can’t talk, hear words, open doors, build things, clean, cook or think.`; };
const WHEN_FOR: Record<string, string> = {
  always: 'what it does the rest of the time', wound: 'just after he winds it up', petted: 'when he pats it', bumped: 'when it walks into something', morning: 'when it gets light', evening: 'when it gets dark', rain: 'when it starts to rain', 'running down': 'when its own spring has nearly run down', asked: 'only when another part does it by name', 'sees anyone': 'when it comes across somebody', 'sees biscuit': 'when it comes across him',
};
/** One that is only for when it is asked is no use until there is something to ask it. */
const whensFor = (some: readonly string[]): string => Object.entries(WHEN_FOR).filter(([k]) => some.includes(k)).map(([k, v]) => `${k} (${v})`).join(', ');
const FIRST: readonly When[] = ALL_WHENS.filter((w) => w !== 'asked');
const either = (all: readonly string[]): string => `(${all.join('|')})`;
/** Only lines that it knows can be written at all, so what is left for him to get right is what they add up to. */
const LINE = `^(${[
  `(go|leave) ${either(BOT_PLACES)}`, `find ${either(BOT_THINGS)}`, `give ${either(WHOM)}`, `follow ${either(WHOM)} [1-6]?[0-9]`, `(walk|repeat) 1?[1-9]`, 'turn -?[1-9][0-9]?[0-9]?', '(wait|dance) [1-5]?[1-9]', `say ${either(SOUNDS)}`, 'light (on|off)', 'feed jar',
  `(set|add) ${either(BOXES)} -?[0-9][0-9]?`, `if (${[...SO, `near ${either(WHOM)}`, `${either(BOXES)} [>=] [0-9][0-9]?`].join('|')})`, 'do [a-z]{2,12}', 'else', 'end',
].join('|')})$`;
const WORDS = `go PLACE. leave PLACE (goes there and puts down what it holds). PLACE is one of ${BOT_PLACES.join(', ')}.
find THING (goes where they are, and picks one up if it is lucky). THING is one of ${BOT_THINGS.join(', ')}.
give WHO (goes to them and hands it over). follow WHO MINUTES (goes to them, wherever they are, and stays beside them). WHO is one of ${WHOM.join(', ')}. anyone is whoever is nearest.
walk STEPS (straight on, whichever way it is facing, until something is in its way). turn DEGREES (to face another way). wait MINUTES. dance MINUTES. say ${SOUNDS.join(' or ')}. light on. light off. feed jar.
set BOX NUMBER. add BOX NUMBER. BOX is red, blue or green. They start at 0, and each remembers one number for as long as it needs.
do NAME (does another part, and then carries on).
if TEST … else … end. TEST is one of ${SO.join(', ')}, near WHO, or a box such as red > 3. maybe is true half the time.
repeat TIMES … end.`;
const EXAMPLE = '["if holding", "give anyone", "add red 1", "else", "find feather", "end", "if red > 2", "dance 5", "set red 0", "end"]';

const piecesFor = (some: readonly When[]): Record<string, unknown> => ({ type: 'object', properties: { name: { type: 'string', pattern: '^[a-z]{3,10}$' }, when: { type: 'string', enum: some }, does: { type: 'string', maxLength: 150 } }, required: ['name', 'when', 'does'], additionalProperties: false });

/** One “end” too many is only a slip of the pen, and changes nothing. */
export function spareEnds(lines: unknown): unknown {
  if (!Array.isArray(lines)) return lines;
  let open = 0;
  return lines.filter((l) => { if (l === 'end') return open > 0 && open-- > 0; if (/^(if|repeat) /.test(String(l))) open++; return true; });
}
/** The same few lines written out again and again, in a part that starts again by itself, only need writing once. */
export function once(lines: unknown): unknown {
  if (!Array.isArray(lines)) return lines;
  for (let k = 1; k <= lines.length / 2; k++) if (lines.length % k === 0 && lines.every((l, i) => l === lines[i % k])) return lines.slice(0, k);
  return lines;
}
/** He decides what his robot is for, writes a part of it, or looks at how it is getting on. It is his to decide, so nothing here says what would be best. */
export async function teachRobot(ask: ReturnType<typeof askLocal>, s: SimState, now: Asking, log: (why: string) => void = () => {}): Promise<Reply | null> {
  const b = s.growth.robot;
  const it = botName(s);
  const system = mindOf(s);
  const parts = b.parts.map((p) => ({ name: p.name, when: p.when, does: p.does, lines: partText(p).map((l) => l.trim()).join('; ') }));
  let user: string;
  let properties: Record<string, unknown>;
  let maxTokens = 520;
  if (now.is === 'purpose') {
    user = `${data({ its_name: b.name ?? undefined, it_was_for: b.name ? b.wants : undefined, before_that: b.before.length ? b.before.map((x) => x.wants) : undefined, why_he_went_off_it: b.name ? b.says : undefined, on_his_mind: s.growth.will.musing || undefined })}
Biscuit has mended a tin robot that he found outside his front door. ${able(now.id)}
It does whatever he writes on its paper roll. Now he decides what it is for. It could be a pet, or a helper, or company for somebody, or something nobody has thought of. It is completely up to him, and there is no right answer. It needn’t be useful, or sensible.${b.name ? ' It is for something different from now on.' : ''}
ideas: 4 things it could be for, in 3 to 8 words each. They are as different from one another as they can be: each is about another part of his life, and at least one is silly.
pick: the one of those that he can’t stop thinking about. It is hardly ever the first, or the most sensible.
name: ${b.name ? 'what it is called already' : 'what he calls it. A name of his own, one or two short words, without “tin” or “robot” in it, and not a neighbour’s'}.
wants: what he wants it to be and do, going by his pick. One plain sentence, first person, calling the robot “it”, under 115 characters.
why: why he wants that, honestly. One plain sentence, first person, under 115 characters.
pieces: the 2 to 5 parts he will have to write for it. Each has a name (one short word of his own), when it is for, and does: exactly what it does then, in one plain sentence starting “It”, under 90 characters, using only what it can really do. If two are for the same when, it does one after the other. Between them they do all of "wants".
when is one of: ${whensFor(FIRST)}, or sees and a neighbour’s name.`;
    properties = { ideas: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'string', maxLength: 120 } }, pick: { type: 'string', maxLength: 120 }, name: b.name ? { type: 'string', enum: [b.name] } : { type: 'string', maxLength: 22 }, wants: { type: 'string', maxLength: 165 }, why: { type: 'string', maxLength: 165 }, pieces: { type: 'array', minItems: 2, maxItems: 5, items: piecesFor(FIRST) } };
  } else if (now.is === 'piece') {
    const p = now.piece!;
    const old = parts.find((x) => x.name === p.name);
    const others = [...parts.filter((x) => x.name !== p.name), ...b.todo.filter((x) => x.name !== p.name && !parts.some((y) => y.name === x.name))];
    user = `${data({ robot: it, what_it_is_for: b.wants, this_part: { name: p.name, when: `${p.when}: ${WHEN_FOR[p.when] ?? `when it comes across ${p.when.slice(5)}`}`, does: p.does }, how_it_is_now: old?.lines, what_he_saw_it_do: old ? b.says : undefined, the_other_parts: others.length ? others : undefined })}
Biscuit is writing the part of ${it} called “${p.name}”. It has to do exactly what "this_part" says it does, and nothing that another part does. The robot goes down the lines in order, and does this part from the top each time it is for.${p.when === 'always' ? ' This one starts again as soon as it gets to the bottom.' : ''} These are the only lines it knows:
${WORDS}
Every if and every repeat has its own end. For example: ${EXAMPLE}
plan: how the lines will do it, step by step, in one or two short sentences.
lines: the lines, in order, ${MOST_LINES} at most, and as few as will do it.
says: what went through his mind while he wrote it: what was hard, what he isn’t sure of, or what he hopes. It doesn’t explain the part again. One plain sentence, first person, calling the robot “it”, under 115 characters.`;
    properties = { plan: { type: 'string', maxLength: 260 }, lines: { type: 'array', minItems: 1, maxItems: MOST_LINES, items: { type: 'string', pattern: LINE } }, says: { type: 'string', maxLength: 165 } };
  } else {
    user = `${data({ robot: it, what_it_is_for: b.wants, why: b.why, its_parts: parts, what_it_did: b.tape.length ? b.tape.map((d) => (d.part ? `${tapeText(d)} (in “${d.part}”)` : tapeText(d))) : 'nothing at all that is on its tape', hours_it_has_been_going: Math.round(b.ran), what_people_said: s.memories.filter((m) => m.act === 'aimed' && m.text.includes(`${it}, his robot`) && / told him that /.test(m.text)).slice(-3).map((m) => m.text) })}
Biscuit has been watching ${it}, his robot, and has read "what_it_did" off its paper tape since he last changed it. Now he makes up his mind about it, honestly. A robot only does what was written, and that isn’t always what he wanted.
says: what he noticed that it really did, or didn’t do, and what he feels about that. One plain sentence, first person, calling the robot “it”, under 115 characters.
verdict: happy (it does what he wanted, and he leaves it alone), fix (one part isn’t doing what he wanted, or he has thought of a new part), change (he would like it to be for something else altogether), or rest (he has had enough of it for now, and puts it away for a few days).
piece: only if it is fix. The name of the part to write again, or a new one, when it is for, and does: exactly what it should do now, in one plain sentence starting “It”, under 90 characters, using only what it can really do. If it isn’t fix, this is null.
when is one of: ${whensFor(ALL_WHENS)}, or sees and a neighbour’s name.
${able(now.id)}`;
    properties = { says: { type: 'string', maxLength: 165 }, verdict: { type: 'string', enum: ['happy', 'fix', 'change', 'rest'] }, piece: { anyOf: [{ type: 'null' }, piecesFor(ALL_WHENS)] } };
    maxTokens = 220;
  }
  const schema = { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
  let wrong = '';
  for (let go = 0; go < 3; go++) {
    const r = (await ask({ system, user: wrong ? `${user}\nHe has had one go at it already, and it wouldn’t do, because ${wrong}. This time it is right.` : user, schema, maxTokens })) as Record<string, unknown> | null;
    if (!r) { wrong = 'it was too long'; log(wrong); continue; }
    const piece = (x: unknown): unknown => (typeof x === 'object' && x !== null ? { ...x, does: tidy((x as Record<string, unknown>).does, 150) } : x);
    const reply = now.is === 'purpose' ? { is: now.is, name: r.name, wants: tidy(r.wants, 165), why: tidy(r.why, 165), pieces: Array.isArray(r.pieces) ? r.pieces.map(piece) : r.pieces }
      : now.is === 'piece' ? { is: now.is, name: now.piece!.name, does: now.piece!.does, lines: now.piece!.when === 'always' ? once(spareEnds(r.lines)) : spareEnds(r.lines), says: tidy(r.says, 165) } : { is: now.is, verdict: r.verdict, says: tidy(r.says, 165), piece: r.verdict === 'fix' ? piece(r.piece) : null };
    const ok = checkAnswer(reply, b);
    if (typeof ok !== 'string') return reply as Reply;
    wrong = ok;
    log(`${ok}: ${JSON.stringify(r)}`);
  }
  return null;
}
