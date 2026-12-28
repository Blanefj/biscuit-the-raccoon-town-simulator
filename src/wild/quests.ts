import { phaseOf } from '../sim/calling';
import { rifts } from '../sim/heart';
import type { SimState } from '../sim/state';
import { villager, VILLAGERS, type VillagerId } from '../sim/villagers';

/** What the board wants doing. All of it comes from how things really are in the live town today. */
export type QuestId = 'friend' | 'pages' | 'dark';
export interface Quest { id: QuestId; /** Changes when it is a new job rather than the same one. */ key: string; title: string; why: string; job: string; needs: number; who: VillagerId | null; coins: number }

const around = (s: SimState): VillagerId[] => VILLAGERS.map((v) => v.id).filter((id) => !s.neighbours.find((n) => n.id === id)?.down);
export function questsFor(s: SimState): Quest[] {
  const day = Math.floor(s.hours / 24);
  const out: Quest[] = [];
  const here = around(s);
  const rift = rifts(s).find((r) => here.includes(r.who));
  // Nobody has fallen out? Then whoever knows him least.
  const who = rift?.who ?? [...here].sort((a, b) => s.friends[a] - s.friends[b])[0];
  if (who) {
    const { name } = villager(who);
    out.push({ id: 'friend', key: `friend:${day}:${who}`, who, needs: 3, coins: 12, title: rift ? `A sweet word for ${name}` : `Supper for ${name}`,
      why: rift ? `${name} and Biscuit have fallen out about ${rift.rift.about}. ${name} isn’t saying much.` : `${name} would like something for supper that doesn’t come from a stall.`,
      job: `Pick 3 pine berries and take them to ${name} in town` });
  }
  const keen = [...s.growth.interests].sort((a, b) => b.heat - a.heat)[0];
  out.push({ id: 'pages', key: `pages:${day}`, who: null, needs: 2, coins: 15, title: 'Loose pages',
    why: keen ? `Biscuit can’t stop thinking about ${keen.name}. They say an old book about that came apart in these woods.` : 'An old book came apart in these woods. Somebody might like it back.', job: 'Find 2 loose pages and bring them to the board' });
  const awake = phaseOf(s.calling) !== 'quiet';
  const dark = awake ? 4 : 2;
  out.push({ id: 'dark', key: `dark:${day}:${dark}`, who: null, needs: dark, coins: 10 + dark * 3, title: awake ? 'Something in the trees' : 'A quiet night’s work',
    why: awake ? 'The well in town is restless, and so are the mirelings. There are more of them every night.' : 'The well in town is asleep, so the woods are nearly quiet. Nearly.', job: `See off ${dark} mirelings, then come back to the board` });
  return out;
}
/** How many mirelings are about. The real well decides. */
export const howMany = (s: SimState): number => 4 + Math.round((s.calling && s.calling.drowned === null ? s.calling.wake : 0) * 9);
