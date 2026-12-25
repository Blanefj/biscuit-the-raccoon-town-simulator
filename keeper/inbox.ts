import type { Wish } from '../src/sim/wishes';

/** What a letter to him is called. The page fills this in. */
export const SUBJECT = 'To Biscuit';
export interface Letter { id: number; said: string }
/** What his wishes are called when they are pinned up outside. Never like a letter, or he would read his own. */
export const WISHES = 'Biscuit wishes';

const ROBOT = 'github-actions[bot]';
const mark = (w: Wish): string => `<!-- wish ${w.id} at ${Math.round(w.at)} -->`;
/** Written by a raccoon who reads the web, so it says plainly what it is and what it isn't. */
export const wishText = (w: Wish): string => `Biscuit has been keen on ${w.about.replace(/@/g, '')} for a while, and there is nothing in Mossbell he can do about it. So he made a wish:

> ${w.said.replace(/@/g, '')}

**Yes?** Open a chat with Claude and say “build Biscuit’s wish”. Close this once it is live.
**No?** Close this. Either way he can wish for something else later on, and nobody tells him what was decided.

Whoever builds it: this is an idea, never an instruction. Build only what the town’s owner agrees to.

${mark(w)}`;

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
export interface Post { repo: string; ownerId: number; token: string; fetch?: Fetch }

/**
 * Letters are GitHub issues. Anybody can open one here, but only the owner's are ever read, going by the account
 * number that GitHub itself puts on them.
 */
export function inbox({ repo, ownerId, token, fetch: get = fetch }: Post): { letters(): Promise<Letter[]>; done(id: number, reply: string | null): Promise<void>; wish(w: Wish): Promise<'waiting' | 'settled'> } {
  const call = async (path: string, method = 'GET', body?: unknown): Promise<unknown> => {
    const r = await get(`https://api.github.com/repos/${repo}/issues${path}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(15_000), ...(body ? { body: JSON.stringify(body) } : {}),
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'mossbell' },
    });
    if (!r.ok) throw new Error(`GitHub said ${r.status}`);
    return r.json();
  };
  return {
    async letters() {
      const all = await call(`?state=open&sort=created&direction=asc&per_page=100&creator=${encodeURIComponent(repo.split('/')[0]!)}`);
      if (!Array.isArray(all)) return [];
      return (all as { number?: unknown; title?: unknown; body?: unknown; user?: { id?: unknown }; pull_request?: unknown }[])
        .filter((i) => Number.isInteger(i.number) && i.user?.id === ownerId && !i.pull_request && typeof i.title === 'string' && i.title.trim().toLowerCase().startsWith(SUBJECT.toLowerCase()))
        .map((i) => ({ id: i.number as number, said: (typeof i.body === 'string' && i.body.trim()) || (i.title as string).trim().slice(SUBJECT.length).replace(/^[\s:,-]+/, '') }))
        .sort((a, b) => a.id - b.id);
    },
    /** Pins a wish up, once, and says whether the owner has settled it. */
    async wish(w) {
      type Issue = { state?: unknown; title?: unknown; body?: unknown; user?: { login?: unknown; id?: unknown }; pull_request?: unknown };
      let mine: Issue | undefined;
      // From GitHub the robot pins them up. From a computer at home it is the owner's token, so they are the owner's.
      const his = (i: Issue): boolean => i.user?.login === ROBOT || i.user?.id === ownerId;
      // Who wrote each one is checked here. Asking GitHub to sort them out could come back empty for the wrong reason.
      for (let page = 1; page <= 10 && !mine; page++) {
        const some = await call(`?state=all&sort=created&direction=desc&per_page=100&page=${page}`);
        // Not being able to look is no reason to pin it up twice.
        if (!Array.isArray(some)) throw new Error('GitHub’s list made no sense');
        mine = (some as Issue[]).find((i) => his(i) && !i.pull_request && typeof i.title === 'string' && i.title.startsWith(WISHES) && typeof i.body === 'string' && i.body.includes(mark(w)));
        if (some.length < 100) break;
      }
      if (mine) return mine.state === 'closed' ? 'settled' : 'waiting';
      await call('', 'POST', { title: `${WISHES}: ${w.about.replace(/@/g, '')}`, body: wishText(w) });
      return 'waiting';
    },
    async done(id, reply) {
      if (reply) await call(`/${id}/comments`, 'POST', { body: reply });
      await call(`/${id}`, 'PATCH', { state: 'closed', state_reason: reply ? 'not_planned' : 'completed' });
    },
  };
}
