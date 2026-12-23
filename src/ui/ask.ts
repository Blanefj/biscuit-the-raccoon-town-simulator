import type { SimState } from '../sim/state';
import { answer, newChat, suggestions } from '../talk';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const MOST = 40;

/** Asking him things. Questions are answered here on the page. They are never sent or kept, and he never feels them. */
export class AskPanel {
  private chat = newChat();
  private asked = new Set<string>();
  private key = '';
  constructor(private state: () => SimState | null, private onToggle: (open: boolean) => void) {
    $('open-ask').addEventListener('click', () => this.toggle());
    $('ask-close').addEventListener('click', () => this.toggle(false));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });
    $<HTMLFormElement>('ask-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const box = $<HTMLInputElement>('ask-text');
      const q = box.value.trim().slice(0, 200);
      if (!q) return;
      box.value = '';
      this.ask(q);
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
  private ask(q: string): void {
    const s = this.state();
    if (!s) return;
    this.asked.add(q);
    this.say(q, 'you');
    this.say(answer(q, s, this.chat), 'him');
    this.key = '';
  }
  private say(text: string, who: 'you' | 'him'): void {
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
