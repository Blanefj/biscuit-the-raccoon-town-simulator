/** What a letter to him is called. The page fills this in. */
export const SUBJECT = 'To Biscuit';
export interface Letter { id: number; said: string }

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
export interface Post { repo: string; ownerId: number; token: string; fetch?: Fetch }

/**
 * Letters are GitHub issues. Anybody can open one here, but only the owner's are ever read, going by the account
 * number that GitHub itself puts on them.
 */
export function inbox({ repo, ownerId, token, fetch: get = fetch }: Post): { letters(): Promise<Letter[]>; done(id: number, reply: string | null): Promise<void> } {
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
    async done(id, reply) {
      if (reply) await call(`/${id}/comments`, 'POST', { body: reply });
      await call(`/${id}`, 'PATCH', { state: 'closed', state_reason: reply ? 'not_planned' : 'completed' });
    },
  };
}
