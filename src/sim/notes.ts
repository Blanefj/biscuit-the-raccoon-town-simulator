/**
 * The notes he leaves about the town. He always writes something of his own. Whoever helps him may find better words
 * later, and nothing he does depends on which it was.
 */
import type { Ground } from './aims';
import { plain } from './crafts';
import { askInNote } from './friend';
import type { SimState } from './state';
import { villager, VILLAGERS, type VillagerId } from './villagers';

export interface Note {
  hours: number; spot: Ground; to: VillagerId | null;
  /** The plan it was part of, and why he had it. */
  about: string; why: string;
  own: string; told?: string;
  /** It is for whoever writes to him: what he calls them, the last thing they said, and what he wanted to ask. */
  friend?: { name: string; said: string; ask: string };
  /** What came back. */
  reply?: string;
}
const ENDS = ['P.S. Have you got any buns?', 'P.S. I can’t think of a P.S.', 'P.S. This is my best handwriting.', 'P.S. If this got wet, it was the weather and not me.'] as const;
/** What he can manage by himself. */
function scrawl(n: Pick<Note, 'hours' | 'to' | 'why' | 'friend'>): string {
  const end = ENDS[Math.floor(n.hours) % ENDS.length]!;
  if (n.friend) return `Dear ${n.friend.name}. ${n.friend.ask || 'I’m writing back, because you wrote to me.'} From Biscuit. ${end}`;
  const hello = n.to ? `Dear ${villager(n.to).name}. This is a note. I wrote it myself.` : `Dear whoever finds this. ${n.why.length < 125 && n.why ? n.why : 'I wanted to leave you something.'}`;
  return `${hello} From Biscuit. ${end}`;
}
export function keepNote(s: SimState, hours: number, spot: Ground, to: VillagerId | null): void {
  const all = s.growth.notes;
  if (all.some((n) => n.hours === hours && n.spot === spot)) return;
  const a = s.growth.doings.aim;
  const from = a?.steps.some((t) => t.do === 'leave' && t.what === 'note' && t.where === spot) ? a : null;
  const n = { hours, spot, to, about: from?.name ?? '', why: from?.why ?? '', ...(to === null && from?.key.startsWith('pen:') && askInNote(s, true) ? { friend: askInNote(s)! } : {}) };
  all.push({ ...n, own: scrawl(n) });
  if (all.length > 24) all.shift();
}
/** Any that were put down before he kept track of them. */
export function gatherNotes(s: SimState): void {
  if (s.me) return;
  const { gone, past } = s.growth.doings;
  // The first time, the ones that have already gone as well, as far as he can remember what they were for.
  if (!s.growth.notes.length) for (const x of gone) {
    if (x.kind !== 'note') continue;
    const plan = past.filter((p) => /\bnote\b|^write to/.test(p.name) && p.done && Math.abs(p.hours - x.hours) < 60).sort((p, q) => Math.abs(p.hours - x.hours) - Math.abs(q.hours - x.hours))[0];
    const to = VILLAGERS.find((v) => v.id === x.by || plan?.name.startsWith(`write to ${v.name}`))?.id ?? null;
    const n = { hours: x.hours, spot: x.spot, to, about: plan?.name ?? '', why: '' };
    s.growth.notes.push({ ...n, own: scrawl(n) });
  }
  for (const l of s.growth.doings.lying) if (l.kind === 'note' && l.by === 'biscuit' && !l.buried) keepNote(s, l.since, l.spot, l.for === 'biscuit' ? null : l.for);
}
export function answered(s: SimState, by: VillagerId, says: string): void {
  const n = [...s.growth.notes].reverse().find((x) => x.to === by && !x.reply);
  if (n) n.reply = says;
}
/** Better words for one he has already left. */
export function tellNote(s: SimState, hours: number, spot: string, words: string): boolean {
  const n = s.growth.notes.find((x) => x.hours === hours && x.spot === spot);
  if (!n || n.told || plain(words, 260) !== words || words.length < 12) return false;
  n.told = words;
  return true;
}
export const wordsOf = (n: Note): string => n.told ?? n.own;
export const lyingNote = (s: SimState, n: Note): boolean => s.growth.doings.lying.some((l) => l.kind === 'note' && l.since === n.hours && l.spot === n.spot);
