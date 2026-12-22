import { SERVER } from './live';

const KEY = 'mossbell.life.v1';
/** The life this browser kept before he moved to the server. Only ever read, never changed or removed. */
export function oldLife(): { text: string; day: number } | null {
  try {
    const text = localStorage.getItem(KEY);
    const raw = JSON.parse(text ?? 'null') as { state?: { hours?: number }; hours?: number } | null;
    const hours = raw?.state?.hours ?? raw?.hours;
    return text && typeof hours === 'number' && Number.isFinite(hours) ? { text, day: Math.floor(hours / 24) + 1 } : null;
  } catch { return null; }
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** Shows a quiet way in, but only on a device that holds an old life, and only while the town is still waiting for one. */
export async function offerMove(): Promise<void> {
  const old = oldLife();
  if (!old) return;
  try {
    const r = await fetch(`${SERVER}/api/health`);
    if (!((await r.json()) as { awaiting?: boolean }).awaiting) return;
  } catch { return; }
  const open = $('move-open');
  open.hidden = false;
  const panel = $('move');
  open.addEventListener('click', () => { panel.hidden = false; $('move-code').focus(); });
  $('move-close').addEventListener('click', () => { panel.hidden = true; });
  $('move-day').textContent = `The Biscuit saved on this device is on day ${old.day}. Moving him makes his the life that everyone watches. This can only be done once.`;
  $('move-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const go = $<HTMLButtonElement>('move-go');
    const said = $('move-said');
    go.disabled = true;
    said.textContent = 'Carrying his things…';
    void fetch(`${SERVER}/api/move`, { method: 'POST', headers: { Authorization: `Bearer ${$<HTMLInputElement>('move-code').value.trim()}`, 'Content-Type': 'application/json' }, body: old.text })
      .then(async (r) => {
        said.textContent = ((await r.json()) as { message?: string }).message ?? 'Something went wrong. He is still safe here.';
        if (r.ok) { open.hidden = true; $('move-form').hidden = true; } else go.disabled = false;
      })
      .catch(() => { said.textContent = 'The town didn’t answer. He is still safe here.'; go.disabled = false; });
  });
}
