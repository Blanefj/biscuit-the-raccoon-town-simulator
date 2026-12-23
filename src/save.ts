import { REPO, type Live } from './live';

const KEY = 'mossbell.life.v1';
/** The life this browser kept, from when each had its own. Only ever read, never changed or removed. */
export function oldLife(): { text: string; day: number } | null {
  try {
    const text = localStorage.getItem(KEY);
    const raw = JSON.parse(text ?? 'null') as { state?: { hours?: number }; hours?: number } | null;
    const hours = raw?.state?.hours ?? raw?.hours;
    return text && typeof hours === 'number' && Number.isFinite(hours) ? { text, day: Math.floor(hours / 24) + 1 } : null;
  } catch { return null; }
}
/** Squeezed small enough to paste into GitHub's form. */
export async function packed(text: string): Promise<string> {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** A quiet way in, only on a device that holds an old life, and only while the town still has its stand-in. */
export function offerMove(live: Live): void {
  const old = oldLife();
  if (!old || live.file?.movedIn !== false) return;
  const open = $('move-open');
  if (!open.hidden) return;
  open.hidden = false;
  $('move-day').textContent = `The Biscuit saved on this device is on day ${old.day}. Moving him makes his the life that everyone watches. Only the town’s owner can do it, and only once.`;
  $<HTMLAnchorElement>('move-link').href = `https://github.com/${REPO}/actions/workflows/life.yml`;
  const copy = $<HTMLButtonElement>('move-copy');
  const said = $('move-said');
  let code = '';
  // Packed before the button is pressed: Safari only allows copying at the very moment of the tap.
  open.addEventListener('click', () => {
    $('move').hidden = false;
    copy.focus();
    void packed(old.text).then((c) => { code = c; copy.disabled = false; }, () => { said.textContent = 'This browser is too old to copy him.'; });
  });
  $('move-close').addEventListener('click', () => { $('move').hidden = true; });
  copy.addEventListener('click', () => {
    navigator.clipboard.writeText(code).then(() => { said.textContent = 'Copied. Now paste him in on GitHub.'; }, () => { said.textContent = 'This browser wouldn’t let him be copied.'; });
  });
}
