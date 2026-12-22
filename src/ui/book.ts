import type { Recap } from '../sim/away';
import type { SimState } from '../sim/state';
import { sketch } from './sketch';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Biscuit's diary, one page at a time. */
export class Book {
  private el = $('diary');
  private index = -1;
  private pages: SimState['diary'] = [];
  private shown = '';
  private read = 0;

  constructor(private onOpen: () => void) {
    $('open-diary').addEventListener('click', () => this.toggle());
    $('diary-close').addEventListener('click', () => this.toggle(false));
    $('older').addEventListener('click', () => this.go(-1));
    $('newer').addEventListener('click', () => this.go(1));
    addEventListener('keydown', (e) => {
      if (this.el.hidden) return;
      if (e.key === 'Escape') this.toggle(false);
      if (e.key === 'ArrowLeft') this.go(-1);
      if (e.key === 'ArrowRight') this.go(1);
    });
    try { this.read = Number(localStorage.getItem('mossbell.read')) || 0; } catch { /* starts unread */ }
  }

  /** Open at a given day, or the latest page. */
  toggle(open = this.el.hidden, day?: number): void {
    if (open) {
      this.onOpen();
      const at = day === undefined ? -1 : this.pages.findIndex((p) => p.day >= day);
      this.index = at >= 0 ? at : this.pages.length - 1;
      this.shown = '';
    }
    this.el.hidden = !open;
    $('open-diary').setAttribute('aria-expanded', String(open));
    if (open) { this.draw(); $('diary-close').focus({ preventScroll: true }); }
  }
  /** After starting over there is nothing left to have read. */
  forget(): void { this.markRead(0); this.toggle(false); }

  update(s: SimState): void {
    const grew = s.diary.length !== this.pages.length || s.diary.at(-1)?.day !== this.pages.at(-1)?.day;
    // Stay on the page being read when old ones fall out of the back.
    if (grew && this.index >= 0) {
      const day = this.pages[this.index]?.day;
      this.index = Math.max(0, s.diary.findIndex((p) => p.day === day));
    }
    this.pages = s.diary;
    const fresh = this.pages.some((p) => p.day > this.read);
    $('open-diary').classList.toggle('fresh', fresh);
    $('open-diary').ariaLabel = fresh ? 'Diary, new page' : 'Diary';
    if (!this.el.hidden) this.draw();
  }

  private go(by: number): void {
    this.index = Math.max(0, Math.min(this.pages.length - 1, this.index + by));
    this.draw();
  }
  private markRead(day: number): void {
    this.read = day;
    try { localStorage.setItem('mossbell.read', String(day)); } catch { /* only affects the dot */ }
  }
  private draw(): void {
    if (this.index < 0) this.index = this.pages.length - 1;
    const page = this.pages[this.index];
    const key = `${page?.day}/${this.pages.length}`;
    if (key === this.shown) return;
    this.shown = key;
    $<HTMLButtonElement>('older').disabled = this.index <= 0;
    $<HTMLButtonElement>('newer').disabled = this.index >= this.pages.length - 1;
    $('diary-day').textContent = page ? `Day ${page.day}` : 'Nothing yet';
    const body = $('diary-text');
    if (!page) {
      const p = document.createElement('p');
      p.textContent = 'He writes a page each night, just before he falls asleep. Come back after bedtime.';
      body.replaceChildren(p);
      $('diary-sketch').replaceChildren();
      return;
    }
    body.replaceChildren(...page.text.map((line) => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    }));
    body.scrollTop = 0;
    $('diary-sketch').replaceChildren(sketch(page.sketch));
    if (page.day > this.read) this.markRead(page.day);
  }
}

/** “While you were away”, and the short wait before it. */
export class Return {
  private el = $('away');
  private firstNew = 0;
  constructor(book: Book) {
    $('away-close').addEventListener('click', () => this.close());
    $('away-diary').addEventListener('click', () => { this.close(); book.toggle(true, this.firstNew); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
  }
  close(): void { if (!this.el.classList.contains('busy')) this.el.hidden = true; }

  progress(done: number): void {
    this.el.hidden = false;
    this.el.classList.add('busy');
    $('away-title').textContent = 'Catching up with Biscuit';
    $('away-fill').style.width = `${Math.round(done * 100)}%`;
  }
  done(): void { this.el.classList.remove('busy'); this.el.hidden = true; }

  show(r: Recap, gone: string, now: string, firstNew: number, capped: boolean): void {
    this.firstNew = firstNew;
    this.el.classList.remove('busy');
    this.el.hidden = false;
    $('away-title').textContent = 'While you were away';
    const span = r.days < 0.95 ? `${Math.max(1, Math.round(r.days * 24))} hours` : r.days < 1.5 ? 'a whole day' : `${Math.round(r.days)} days`;
    $('away-span').textContent = capped
      ? `You were gone ${gone}. He got through ${span} of his own, then waited for you.`
      : `You were gone ${gone}. For Biscuit, that was ${span}.`;
    $('away-lines').replaceChildren(...r.lines.map((l) => {
      const li = document.createElement('li');
      const when = document.createElement('small');
      when.textContent = l.when;
      li.append(l.text, when);
      return li;
    }));
    const h = r.habits;
    const list = h.length > 1 ? `${h.slice(0, -1).join(', ')} and ${h[h.length - 1]}` : h[0];
    $('away-habits').textContent = list ? `${r.lines.length ? 'He also' : 'He'} ${list}.` : r.lines.length ? '' : 'It was a quiet stretch.';
    $('away-now').textContent = `Right now he’s ${now}.`;
    const diary = $('away-diary');
    diary.hidden = r.pages === 0;
    diary.textContent = r.pages === 1 ? 'Read his diary page' : `Read ${r.pages} diary pages`;
    $('away-close').focus({ preventScroll: true });
  }
}
export function duration(seconds: number): string {
  const m = seconds / 60;
  if (m < 90) return `${Math.round(m)} minutes`;
  if (m < 60 * 36) return `${Math.round(m / 60)} hours`;
  return `${Math.round(m / 1440)} days`;
}
