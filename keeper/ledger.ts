import { readIfThere, writeSafely } from './files';

/** The most that may ever be spent in one UTC day on a service that charges. Settings can lower it, and nothing can raise it. */
export const MOST_PER_DAY = 1;

/** For services used on a free plan, where the provider's own allowance is the limit. */
export const NO_LIMIT = Infinity;
/** What today's limit is. Anything set by hand counts, and a service that charges always has one. */
export const limitFor = (paid: boolean, setting: string | undefined): number => (setting?.trim() ? Math.min(MOST_PER_DAY, Number(setting)) : paid ? MOST_PER_DAY : NO_LIMIT);

export type Kind = 'interest' | 'research' | 'design' | 'reflect' | 'pastime' | 'heard' | 'program' | 'aim' | 'remember' | 'diary';
interface Book { day: string; spent: number; byKind: Partial<Record<Kind, number>>; last: Partial<Record<Kind, number>>; calls: number }
export interface Ticket { kind: Kind; worst: number; day: string; settled: boolean; /** When this kind was last asked about, before now. */ before: number | undefined }

/**
 * Money is taken out of the day's allowance before a call is made, at the most that call could cost, and the
 * unused part is put back afterwards. If the run dies, or the answer never comes, the money stays spent.
 */
export class Ledger {
  private book: Book;
  readonly cap: number;
  constructor(private path: string, cap: number = MOST_PER_DAY, private now: () => number = Date.now) {
    this.cap = cap === NO_LIMIT ? cap : Math.min(MOST_PER_DAY, Number.isFinite(cap) && cap >= 0 ? cap : 0);
    const raw = readIfThere(path);
    if (raw === null) this.book = this.blank();
    else {
      // An unreadable ledger throws here, which leaves him to think for himself. Guessing could overspend.
      const b = JSON.parse(raw) as Book;
      if (typeof b.day !== 'string' || !Number.isFinite(b.spent) || b.spent < 0 || !b.byKind || !b.last) throw new Error('The spending ledger is damaged.');
      this.book = b;
    }
    writeSafely(path, JSON.stringify(this.book));
  }
  private blank(): Book { return { day: this.today(), spent: 0, byKind: {}, last: {}, calls: 0 }; }
  private today(): string { return new Date(this.now()).toISOString().slice(0, 10); }
  private turn(): void {
    // Only ever forward: a clock set back must not hand out a second allowance.
    if (this.today() > this.book.day) this.book = { ...this.blank(), last: this.book.last };
  }
  /** For the log. */
  get sofar(): string { return this.cap === NO_LIMIT ? `${this.calls} calls today, no limit` : `$${this.spent.toFixed(3)} of $${this.cap.toFixed(2)} today`; }
  get spent(): number { this.turn(); return this.book.spent; }
  get calls(): number { this.turn(); return this.book.calls; }
  since(kind: Kind): number { return this.now() - (this.book.last[kind] ?? 0); }

  /** Set aside the worst case, or return null when it would not fit in the day or in this kind's share of it. */
  reserve(kind: Kind, worst: number, share = 1): Ticket | null {
    this.turn();
    if (!Number.isFinite(worst) || worst <= 0) return null;
    if (this.book.spent + worst > this.cap || (this.book.byKind[kind] ?? 0) + worst > this.cap * share) return null;
    const before = this.book.last[kind];
    const next: Book = { ...this.book, calls: this.book.calls + 1, spent: this.book.spent + worst, byKind: { ...this.book.byKind, [kind]: (this.book.byKind[kind] ?? 0) + worst }, last: { ...this.book.last, [kind]: this.now() } };
    // On disk first. If that fails this throws, and no call is made.
    writeSafely(this.path, JSON.stringify(next));
    this.book = next;
    return { kind, worst, day: this.book.day, settled: false, before };
  }
  /** For a call that was turned away and certainly cost nothing. The money goes back, and he may ask again sooner. */
  cancel(t: Ticket): void {
    if (t.settled) return;
    if (t.before === undefined) delete this.book.last[t.kind]; else this.book.last[t.kind] = t.before;
    this.settle(t, 0);
    // Nothing is settled across midnight, but his place in the queue still counts.
    writeSafely(this.path, JSON.stringify(this.book));
  }
  /** Put back what was not used. */
  settle(t: Ticket, actual: number): void {
    if (t.settled || !Number.isFinite(actual) || actual < 0) return;
    t.settled = true;
    this.turn();
    if (t.day !== this.book.day) return;
    const change = actual - t.worst;
    this.book.spent = Math.max(0, this.book.spent + change);
    this.book.byKind[t.kind] = Math.max(0, (this.book.byKind[t.kind] ?? 0) + change);
    writeSafely(this.path, JSON.stringify(this.book));
  }
}
