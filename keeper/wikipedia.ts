export interface Page { title: string; url: string; text: string }

const API = 'https://en.wikipedia.org/w/api.php';
const MOST_BYTES = 3_000_000;
const MOST_TEXT = 12_000;

const pause = (seconds: number): Promise<void> => new Promise((done) => { setTimeout(done, seconds * 1000); });

async function get(query: Record<string, string>, fetcher: typeof fetch, tries = 3): Promise<unknown> {
  const r = await fetcher(`${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...query })}`, {
    // This one address, by GET, and nowhere it might point to.
    method: 'GET', redirect: 'error', headers: { 'User-Agent': 'storybook-town-reader/1.0' }, signal: AbortSignal.timeout(20_000),
  });
  if (r.status === 429 && tries > 1) {
    // GitHub's machines share addresses with many others. Wait as long as Wikipedia asks, within reason.
    const wait = Number(r.headers.get('retry-after') ?? 20);
    if (!(wait >= 0 && wait <= 45)) return null;
    await pause(wait + 1);
    return get(query, fetcher, tries - 1);
  }
  if (!r.ok) { console.log(`Wikipedia answered ${r.status}`); return null; }
  const text = await r.text();
  return text.length > MOST_BYTES ? null : (JSON.parse(text) as unknown);
}

/** Search the encyclopedia and read one page of what comes up. Looking is all this can do. */
export async function lookUp(subject: string, known = 0, fetcher: typeof fetch = fetch): Promise<Page | null> {
  const found = (await get({ list: 'search', srsearch: subject, srlimit: '3', srnamespace: '0', srprop: '' }, fetcher)) as { query?: { search?: { pageid?: unknown }[] } } | null;
  const ids = (found?.query?.search ?? []).map((p) => p.pageid).filter((id): id is number => Number.isInteger(id));
  if (ids.length === 0) return null;
  // The best match first. Once he knows a few things, he looks a little further afield.
  const id = ids[Math.floor(known / 3) % ids.length]!;
  const got = (await get({ prop: 'extracts', pageids: String(id), explaintext: '1', exlimit: '1' }, fetcher)) as { query?: { pages?: { title?: unknown; extract?: unknown }[] } } | null;
  const p = got?.query?.pages?.[0];
  if (typeof p?.title !== 'string' || typeof p.extract !== 'string' || p.extract.length < 200) return null;
  return { title: p.title, url: `https://en.wikipedia.org/?curid=${id}`, text: p.extract.slice(0, MOST_TEXT) };
}
