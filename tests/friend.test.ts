import { describe, expect, it } from 'vitest';
import { handsBack, meetFriend, sinceLastNote, writeBack } from '../keeper/friend';
import { askLocal, mindOf, mull, recites, whole, type LocalSend } from '../keeper/local';
import { firstDay, lastLetter, plan } from '../keeper/plan';
import { answer, newChat } from '../src/talk';
import { deliver, factsIn, leaves, nameIn, onStep, spotPost, STEP, thinkOfFriend, canOpen, canReread, foldPost, knows, LONGEST, openPost, owesNote, type Post } from '../src/sim/friend';
import { keepNote, wordsOf } from '../src/sim/notes';
import { dwell } from '../src/sim/story';
import { activity } from '../src/sim/activities';
import { available, weigh } from '../src/sim/mind';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { HOUR, Timeline, type LifeFile } from '../src/timeline';

const NOON = Date.UTC(2027, 0, 5, 12);
const nothing = (): void => {};
const again = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const LETTER = `Dear Biscuit,

I'm the voice you hear, and the gentle reader you leave notes for. My name is Robin. I'm a person, which is a big sort of animal with no tail and not much fur.

I live outside Mossbell, in a place you can't walk to. I can't come in, but I can see the town from here, and I read your diary. I hope that's all right.

I can't always answer, but if I'm quiet it doesn't mean I've gone. I write because I like you, and I like how you see things.

You can ask me anything.

Your friend, Robin`;
const lines = leaves(LETTER)!;
const met = (s: Simulation): boolean => s.offerFriend(9, 'They’ve got no tail. I don’t know how they balance.', 'puzzled', 'I think they’re very tall, with cold ears.', 'What do you have for breakfast?');
/** He has had the letter, and read it. */
const friends = (seed = 4): Simulation => {
  const sim = new Simulation(undefined, seed);
  sim.offerPost(9, lines);
  openPost(sim.state);
  met(sim);
  foldPost(sim.state, nothing, nothing);
  return sim;
};
const say = (...all: unknown[]): LocalSend => { let i = 0; return async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(all[Math.min(i++, all.length - 1)]) } }] }); };

describe('a letter from outside', () => {
  it('is taken whole or not at all', () => {
    expect(lines[0]).toBe('Dear Biscuit,');
    expect(lines).toHaveLength(6);
    expect(lines.join(' ')).toContain('no tail and not much fur.');
    expect(leaves('Hello. '.repeat(400))).toBeNull();
    expect(leaves(`Look at this: https://example.com ${'and so on. '.repeat(30)}`)).toBeNull();
    expect(leaves(12)).toBeNull();
    expect(leaves('One sentence of it. '.repeat(40))!.every((l) => l.length <= 400)).toBe(true);
    expect(leaves('a'.repeat(LONGEST + 1))).toBeNull();
  });
  it('tells him who they are, in their own words', () => {
    expect(nameIn(lines)).toBe('Robin');
    expect(nameIn(['Hello.', 'Your friend, Otto'])).toBeNull();
    expect(nameIn(['Hello there.'])).toBeNull();
    const facts = factsIn(lines);
    expect(facts).toContain('I live outside Mossbell, in a place you can’t walk to.');
    expect(facts.some((f) => /My name is/.test(f))).toBe(false);
    expect(factsIn(['I’m glad you wrote. Do I like buns? I like buns.'])).toEqual(['I like buns.']);
  });
  it('is found on the step, opened, read and kept', () => {
    const s = new Simulation(undefined, 4).state;
    expect(deliver(s, 9, lines)).toBe(true);
    expect(knows(s)).toBe(false);
    expect(canOpen(s)).toBe(false);
    Object.assign(s.body, { x: STEP.x + 400, y: STEP.y, inside: null, pose: 'walk' });
    expect(spotPost(s, nothing)).toBeNull();
    s.body.x = STEP.x + 30;
    expect(spotPost(s, nothing)).toMatch(/Post/);
    expect(spotPost(s, nothing)).toBeNull();
    expect(canOpen(s)).toBe(true);
    expect(answer('any post?', s, newChat())).toMatch(/haven’t opened it/);
    expect(onStep(s)).toBe(true);
    openPost(s);
    expect(onStep(s)).toBe(false);
  });
  it('is wanted more than most things', () => {
    const s = new Simulation(undefined, 4).state;
    s.hours = 34;
    deliver(s, 9, lines);
    const mail = activity('mail');
    expect(available(s, mail)).toBe(false);
    s.growth.friend.post[0]!.found = true;
    expect(available(s, mail)).toBe(true);
    expect(weigh(s, mail, null).score).toBeGreaterThan(Math.max(...(['stones', 'browse', 'sniff'] as const).map((x) => weigh(s, activity(x), null).score)));
  });
  it('gets read in the town, by himself, sooner or later', () => {
    const sim = new Simulation(undefined, 7);
    sim.offerPost(9, lines);
    for (let i = 0; i < 1200 * 72 && !knows(sim.state); i++) sim.step();
    expect(knows(sim.state)).toBe(true);
    expect(sim.state.growth.friend.name).toBe('Robin');
    expect(sim.state.growth.friend.post[0]).toMatchObject({ found: true, times: 1 });
  });
  it('is never given to him twice, or out of order', () => {
    const sim = new Simulation(undefined, 4);
    expect([sim.offerPost(9, lines), sim.offerPost(9, lines), sim.offerPost(8, lines), sim.offerPost(10, ['<b>'.repeat(200)]), sim.offerPost(10, [])]).toEqual([true, false, false, false, false]);
  });
});

describe('his friend', () => {
  it('has a name from then on, and stays somebody he has never seen', () => {
    const s = friends().state;
    const f = s.growth.friend;
    expect(f).toMatchObject({ name: 'Robin', picture: 'I think they’re very tall, with cold ears.', ask: 'What do you have for breakfast?', now: null });
    expect(f.says.length).toBeGreaterThan(3);
    s.hours = Math.ceil(s.hours) + 1;
    dwell(s, nothing);
    expect(s.growth.story.on.some((m) => m.kind === 'friend')).toBe(true);
    expect(s.growth.self.some((b) => b.text.includes('Robin'))).toBe(true);
    expect(mindOf(s)).toContain('no tail and not much fur');
    expect(mindOf(new Simulation(undefined, 4).state)).not.toContain('a_friend_outside');
    expect([0, 1, 2].map((i) => answer(`do you know who i am${'?'.repeat(i)}`, s, newChat())).join()).toMatch(/Robin/);
  });
  it('is called by it when they speak to him', () => {
    const sim = friends();
    sim.offerWord(12, { said: 'I like toast in the morning.', thought: 'TOAST.', feeling: 0.5, topic: null, friend: 'nobody', place: 'nowhere', food: 'nothing' });
    const s = sim.state;
    expect(s.memories.at(-1)!.text).toBe('He heard Robin say: “I like toast in the morning.”');
    expect(s.growth.friend.says).toContain('I like toast in the morning.');
    expect(s.growth.friend.now).toMatchObject({ id: 12, post: null });
    expect(answer('did you hear me?', s, newChat())).toContain('I heard Robin say: “I like toast in the morning.”');
    expect(sim.offerFriend(12, 'They have toast. We’d get on.', 'glad', 'I think they live near a bakery.', 'Who makes the toast?')).toBe(true);
    expect(s.growth.friend).toMatchObject({ picture: 'I think they live near a bakery.', ask: 'Who makes the toast?', before: [{ text: 'I think they’re very tall, with cold ears.' }] });
  });
  it('only takes words that could be his', () => {
    const sim = new Simulation(undefined, 4);
    sim.offerPost(9, lines);
    openPost(sim.state);
    const no = (made: unknown, felt: unknown = 'glad'): boolean => sim.offerFriend(9, made, felt, null, null);
    expect([no('He has no tail at all.'), no('Biscuit likes it a lot.'), no('no end to this sentence'), no('It was good to read.', 'constructor'), no(7)]).toEqual([false, false, false, false, false]);
    expect(sim.offerFriend(8, 'It was good to read.', 'glad', null, null)).toBe(false);
    expect(sim.offerFriend(9, 'It was good to read.', 'glad', 'She is tall.', 'Not a question.')).toBe(true);
    foldPost(sim.state, nothing, nothing);
    expect(sim.state.growth.friend).toMatchObject({ picture: '', ask: '' });
  });
  it('can be a friend without any mind to help him', () => {
    const s = new Simulation(undefined, 4).state;
    deliver(s, 9, lines);
    openPost(s);
    foldPost(s, nothing, nothing);
    expect(s.growth.friend.name).toBe('Robin');
    s.hours += 40;
    thinkOfFriend(s, nothing);
    expect(s.growth.friend.now).toBeNull();
  });
  it('gets a letter read again now and then, and never too often', () => {
    const s = friends().state;
    expect(canReread(s)).toBe(false);
    s.hours += 24 * 7;
    expect(canReread(s)).toBe(true);
    const seen: string[] = [];
    foldPost(s, (_i, what) => seen.push(what), nothing);
    expect(seen[0]).toMatch(/read it again/);
    expect((s.growth.friend.post[0] as Post).times).toBe(2);
    expect(canReread(s)).toBe(false);
  });
  it('is missed a little when they are quiet, without any fuss', () => {
    const s = friends().state;
    const said: number[] = [];
    const mark = (_id: string, _w: string, _n: string, joy: number): void => { said.push(joy); };
    s.body.pose = 'idle';
    for (let i = 0; i < 24 * 50; i++) { s.hours++; thinkOfFriend(s, mark); }
    expect(said).toHaveLength(2);
    expect(Math.min(...said)).toBeGreaterThanOrEqual(0);
  });
  it('gets a note that really is for them', () => {
    const s = friends().state;
    expect(owesNote(s)).toBe(true);
    s.hours += 5;
    s.growth.doings.aim = { id: 1, key: 'pen:0', name: 'leave a note on the hill for Robin', why: 'They wrote to me.', steps: [{ do: 'leave', what: 'note', where: 'hilltop' }], at: 0, tries: 0, began: 0, touched: 0, puzzle: null, asked: [], from: null } as unknown as SimState['growth']['doings']['aim'];
    keepNote(s, s.hours, 'hilltop', null);
    const n = s.growth.notes.at(-1)!;
    expect(n.friend).toMatchObject({ name: 'Robin', ask: 'What do you have for breakfast?' });
    expect(wordsOf(n)).toMatch(/^Dear Robin\. What do you have for breakfast\?/);
    expect(s.growth.friend).toMatchObject({ ask: '', asked: ['What do you have for breakfast?'] });
    expect(owesNote(s)).toBe(false);
    // One left for anybody is still for anybody.
    s.growth.doings.aim = null;
    keepNote(s, s.hours + 1, 'well' as never, null);
    expect(s.growth.notes.at(-1)!.friend).toBeUndefined();
  });
  it('leaves old lives as they were', () => {
    const old = again(new Simulation(undefined, 4).save()) as unknown as { growth: Record<string, unknown> };
    delete old.growth.friend;
    const s = new Simulation(old as unknown as SimState).state;
    expect(s.growth.friend).toMatchObject({ name: null, post: [], now: null });
  });
});

describe('his mind, and the letter', () => {
  const now = { id: 9, post: 9, said: lines.join(' '), at: 0, answer: null };
  const good = { made: "They've got no tail, and they don't seem to mind", felt: 'puzzled', picture: 'I think they sit by a big window.', ask: 'What is it like without a tail?' };
  it('says what he makes of it, and is asked again if it slips', async () => {
    const s = new Simulation(undefined, 4).state;
    expect(await meetFriend(askLocal(say({ ...good, made: 'He has no tail.' }, good)), s, now)).toEqual({ made: 'They’ve got no tail, and they don’t seem to mind.', felt: 'puzzled', picture: good.picture, ask: good.ask });
    expect(await meetFriend(askLocal(say({ made: 'She is nice.', felt: 'glad' })), s, now)).toBeNull();
    expect(await meetFriend(askLocal(say({ ...good, picture: 'He is tall.', ask: 'I wonder.' })), s, now)).toMatchObject({ picture: null, ask: null });
  });
  it('asks something of his own, and never hands back what they asked him', async () => {
    const theirs = ['What was the best part of yours?', 'And did the buns ever come?', 'How are you?'];
    for (const q of ['What was the best part of your day today, and did the buns ever come?', 'Did the buns come?', 'How are you?']) expect(handsBack(q, theirs)).toBe(true);
    for (const q of ['What does your wife like to eat?', 'Do you ever get buns where you live?', 'What can you see from your desk?']) expect(handsBack(q, theirs)).toBe(false);
    const s = new Simulation(undefined, 4).state;
    const said = { ...now, said: `${now.said} What was the best part of your day? Did the buns ever come?` };
    const back = { ...good, ask: 'What was the best part of your day, and did the buns ever come?' };
    expect((await meetFriend(askLocal(say(back, good)), s, said))?.ask).toBe(good.ask);
    expect(await meetFriend(askLocal(say(back, back)), s, said)).toMatchObject({ felt: good.felt, ask: null });
    // A second try that comes to nothing doesn't lose what he made of the letter.
    expect(await meetFriend(askLocal(say(back, { made: '' })), s, said)).toMatchObject({ felt: good.felt, ask: null });
  });
  it('writes back', async () => {
    const s = friends().state;
    const n = { hours: 1, spot: 'hilltop' as const, to: null, about: '', why: '', own: 'x', friend: { name: 'Robin', said: 'I like buns.', ask: '' } };
    const words = 'Dear Robin. I like buns as well. The wind took my hat today. From Biscuit.';
    expect(await writeBack(askLocal(say({ words })), s, n)).toBe(words);
    expect(await writeBack(askLocal(say({ words: 'Dear Robin. He likes buns as well, and he had one. From Biscuit.' })), s, n)).toBeNull();
    expect(await writeBack(askLocal(say({ words })), s, { ...n, friend: undefined })).toBeNull();
    // Their own question isn't an answer.
    const m = { ...n, friend: { ...n.friend, said: 'And did the buns ever come?' } };
    const back = 'Dear Robin. The wind took my hat today. Did the buns ever come? From Biscuit.';
    expect(await writeBack(askLocal(say({ words: back }, { words })), s, m)).toBe(words);
    expect(await writeBack(askLocal(say({ words: back })), s, m)).toBeNull();
  });
  it('is shown what they asked in a letter, even one that says nothing about themselves', async () => {
    const sim = friends();
    const s = sim.state;
    const note = (hours: number) => ({ hours, spot: 'hilltop' as const, to: null, about: '', why: '', own: 'x', friend: { name: 'Robin', said: 'I like how you see things.', ask: '' } });
    s.growth.notes.push(note(s.hours + 1));
    s.hours += 5;
    const pretend = 'Dear Biscuit, here is a pretend story. What if a runaway cart was rolling towards Otto, and you could pull a rope to turn it? Would you pull the rope? And why?';
    expect(sim.offerPost(10, leaves(pretend)!)).toBe(true);
    openPost(s);
    foldPost(s, nothing, nothing);
    const n = note(s.hours + 1);
    s.growth.notes.push(n);
    expect(sinceLastNote(s, n)).toEqual({ letter: pretend, asked: ['What if a runaway cart was rolling towards Otto, and you could pull a rope to turn it?', 'Would you pull the rope?', 'And why?'] });
    let shown = '';
    const words = 'Dear Robin. I would pull the rope, because Otto is my friend. From Biscuit.';
    const send: LocalSend = async (b) => { shown = JSON.stringify(b); return say({ words })(b); };
    expect(await writeBack(askLocal(send), s, n)).toBe(words);
    expect(shown).toContain('runaway cart');
    // Once he has written back, it isn't put to him again.
    expect(sinceLastNote(s, note(n.hours + 5))).toEqual({ letter: '', asked: [] });
    // Something said out loud since then still is.
    s.growth.murks.voices!.push({ said: 'Did you sleep well?', feeling: 0.5, at: n.hours + 2 });
    expect(sinceLastNote(s, note(n.hours + 5)).asked).toEqual(['Did you sleep well?']);
  });
  it('goes through the post, onto the step and into his life, the same everywhere', async () => {
    const file = firstDay(NOON);
    let asked = 0;
    const next: LifeFile = again(await plan(file, {
      rules: 'r', now: NOON + 60_000, help: () => null, words: [{ id: 9, said: lines[0]!, lines }], mull: async (_s, c) => ({ key: c.could[c.usual]!.key, thought: '', musing: '' }),
      meeting: async (_s, x) => { asked++; expect(x.said).toContain('no tail'); return { made: 'They read my diary. I’ll have to spell better.', felt: 'amazed', picture: 'I think they’re tall.', ask: 'Do you like cheese?' }; },
    }));
    expect(lastLetter(next)).toBe(9);
    expect(next.gifts.filter((g) => g.kind === 'post')).toHaveLength(1);
    const live = (): SimState => { const t = new Timeline(again(next)); while (t.n < next.n + 6.5 * HOUR) t.step(); return t.sim.save(); };
    const s = live();
    expect(s).toEqual(live());
    expect(s.growth.friend.name).toBe('Robin');
    expect(asked).toBe(1);
    expect(s.growth.friend.picture).toBe('I think they’re tall.');
    // Looking again later doesn't bring it twice.
    const later = await plan(again(next), { rules: 'r', now: NOON + 120_000, help: () => null, words: [{ id: 9, said: lines[0]!, lines }] });
    expect([...later.gifts, ...later.state.growth.friend.post].filter((g) => 'kind' in g && g.kind === 'post').length).toBeLessThanOrEqual(1);
  }, 120_000);
});

describe('thoughts that go wrong', () => {
  it('knows reading out a rule from having a thought', () => {
    expect(recites('The rule says find a snack. The rule says go and see Wren when it’s evening and')).toBe(true);
    expect(recites('My rule says cheese first.')).toBe(true);
    expect(recites('I’ll find a snack before Wren does.')).toBe(false);
    expect(recites('I don’t like rules much.')).toBe(false);
  });
  it('finishes a thought, or leaves it out', () => {
    expect(whole('Off to see Wren', 110)).toBe('Off to see Wren.');
    expect(whole('I like it here. I could stay all day and', 110)).toBe('I like it here.');
    expect(whole('I’m going to find a snack and', 110)).toBe('');
    expect(whole('Is it Tuesday?', 110)).toBe('Is it Tuesday?');
    expect(whole('', 110)).toBe('');
    expect(whole(`I’m full. ${'a lot of words '.repeat(7)}`.slice(0, 110), 110)).toBe('');
  });
  it('asks once more, and then does it without a word', async () => {
    const s = new Simulation(undefined, 4).state;
    const could = { key: 'fish::', label: 'fishing', pull: 0.9, why: '' };
    const c = { id: 1, could: [could, { ...could, key: 'nap::', label: 'a nap' }], usual: 0, want: null, made: false } as never;
    const bad = { choice: 1, thought: 'The rule says find a snack. The rule says go', turning_over: 'Is it nice in the river?' };
    expect((await mull(askLocal(say(bad, { ...bad, thought: 'I can smell fish' })), s, c))!.thought).toBe('I can smell fish.');
    expect((await mull(askLocal(say(bad)), s, c))!.thought).toBe('');
  });
});
