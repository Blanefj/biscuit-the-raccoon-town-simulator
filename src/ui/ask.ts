import type { SimState } from '../sim/state';
import { REPO } from '../live';
import { answer, newChat, suggestions } from '../talk';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const MOST = 40;
const OWNER = 'mossbell.owner';
const SENT = 'mossbell.sent';
/** Enough of it to know it again, however it was tidied on the way. */
const gist = (words: string): string => words.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
const remembered = (): boolean => { try { return localStorage.getItem(OWNER) === 'yes'; } catch { return false; } };

/**
 * Asking him things. Questions are answered here on the page. They are never sent or kept, and he never feels them.
 * Telling him something is different: that goes to him as a letter on GitHub, and only the owner's are read.
 */
export class AskPanel {
  private chat = newChat();
  private asked = new Set<string>();
  private key = '';
  constructor(private state: () => SimState | null, private onToggle: (open: boolean) => void, private coming: () => { said: string | null; minutes: number } | null, private sent: () => void = () => {}) {
    $('ask-tell').hidden = !remembered();
    $('ask-tell').addEventListener('click', () => this.tell());
    $('open-ask').addEventListener('click', () => this.toggle());
    $('ask-close').addEventListener('click', () => this.toggle(false));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });
    $<HTMLFormElement>('ask-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const box = $<HTMLInputElement>('ask-text');
      const q = box.value.trim().slice(0, 200);
      if (!q) return;
      box.value = '';
      if (!this.owner(q)) this.ask(q);
    });
    // A phone's keyboard slides over the page, so sit on top of it.
    const seen = window.visualViewport;
    const lift = (): void => {
      const under = seen ? Math.max(0, innerHeight - seen.height - seen.offsetTop) : 0;
      $('ask').style.setProperty('--keys', `${under}px`);
      $('ask').classList.toggle('typing', under > 120);
    };
    seen?.addEventListener('resize', lift);
    seen?.addEventListener('scroll', lift);
  }
  get open(): boolean { return !$('ask').hidden; }
  toggle(open = !this.open): void {
    if (open === this.open || (open && !this.state())) return;
    if (!open && $('ask').contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    $('ask').hidden = !open;
    $('open-ask').setAttribute('aria-expanded', String(open));
    this.key = '';
    this.onToggle(open);
    // On a phone this would throw the keyboard up over him before anyone had asked for it.
    if (open && matchMedia('(hover: hover)').matches) $('ask-text').focus();
  }
  /** Only decides whether this device shows the button. Whose words reach him is up to GitHub, which knows who is signed in. */
  private owner(q: string): boolean {
    const m = /^(?:i am|i['’]?m) (not )?(?:your|the) owner[.!]*$/i.exec(q);
    if (!m) return false;
    try { if (m[1]) localStorage.removeItem(OWNER); else localStorage.setItem(OWNER, 'yes'); } catch { /* until the page is closed, then */ }
    $('ask-tell').hidden = !!m[1];
    this.say(q, 'you');
    this.say(m[1] ? 'All right. Then we’ll just talk.' : 'Oh! It’s YOU. Write something and press Tell, and I’ll really hear it. If you press it with nothing written, you can send me a whole LETTER.', 'him');
    return true;
  }
  /** Opens a letter on GitHub with the words filled in. Nothing is sent until they press the button there. */
  private tell(): void {
    const box = $<HTMLInputElement>('ask-text');
    const q = box.value.trim().slice(0, 200);
    const post = (body: string): void => { window.open(`https://github.com/${REPO}/issues/new?${new URLSearchParams({ title: 'To Biscuit', body }).toString()}`, '_blank', 'noopener'); };
    if (!q) {
      // Nothing typed, so it is a real letter he is after, and there is more room for that over there.
      post('Dear Biscuit,\n\n\n\nYour friend, ');
      this.say('Write him a letter on GitHub, up to a page long, and press Create there. Anyone can read it. It’ll turn up on his doorstep, and he’ll open it when he finds it.', 'note');
      this.sent();
      return;
    }
    post(q);
    box.value = '';
    this.say(q, 'you');
    this.say('Press Create on GitHub to send it. Anyone can read it there. He’ll hear it in about five minutes, and his answer will turn up here.', 'note');
    try { localStorage.setItem(SENT, q); } catch { /* his answer is still in his thought bubble */ }
    this.sent();
  }
  private ask(q: string): void {
    const s = this.state();
    if (!s) return;
    this.asked.add(q);
    this.say(q, 'you');
    this.say(answer(q, s, this.chat), 'him');
    this.key = '';
  }
  /** What he made of the last thing this device told him, once he has heard it. */
  private reply(s: SimState): void {
    const told = s.growth.told;
    if (!told) return;
    try {
      const sent = localStorage.getItem(SENT);
      if (!sent || gist(sent) !== gist(told.said)) return;
      localStorage.removeItem(SENT);
    } catch { return; }
    this.say(`He heard: “${told.said}”`, 'note');
    this.say(told.thought, 'him');
  }
  private say(text: string, who: 'you' | 'him' | 'note'): void {
    const log = $('ask-log');
    const p = document.createElement('p');
    p.className = who;
    p.textContent = text;
    log.append(p);
    while (log.children.length > MOST) log.firstElementChild!.remove();
    log.scrollTop = log.scrollHeight;
  }
  update(s: SimState): void {
    if (!this.open) return;
    this.reply(s);
    const c = this.coming();
    const line = c ? `${c.said === null ? 'A letter is on its way to his doorstep.' : `On its way to him: “${c.said}”`} About ${c.minutes} min.` : '';
    if ($('ask-coming').textContent !== line) { $('ask-coming').textContent = line; $('ask-coming').hidden = !line; }
    const now = suggestions(s, this.asked);
    if (now.join() === this.key) return;
    this.key = now.join();
    $('ask-ideas').replaceChildren(...now.map((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.addEventListener('click', () => this.ask(t));
      return b;
    }));
    $('ask-ideas').scrollLeft = 0;
    $('ask-log').scrollTop = $('ask-log').scrollHeight;
  }
}
