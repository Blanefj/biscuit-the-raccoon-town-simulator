import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstDay } from '../keeper/plan';
import { Live } from '../src/live';
import { HOUR, TICK_MS } from '../src/timeline';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('looking in on him', () => {
  it('keeps going on a slow phone instead of starting again with the same news', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { hidden: false, addEventListener: () => {} });
    vi.stubGlobal('addEventListener', () => {});
    let file = { ...firstDay(Date.now() - 2 * HOUR * TICK_MS), rules: __RULES__ };
    let looks = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('clock')) return new Response(null);
      looks++;
      return new Response(JSON.stringify(file));
    });
    const live = new Live();
    let arrived = 0;
    live.onArrive = () => { arrived++; };
    live.start();
    await vi.advanceTimersByTimeAsync(0);
    // So slow that each frame manages only fifty ticks, ten frames a second.
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 100) + Date.now());
    for (let i = 0; i < 3500 && !arrived; i++) { live.run(() => {}); await vi.advanceTimersByTimeAsync(100); }
    expect(looks).toBeGreaterThan(2);
    expect(arrived).toBe(1);
    // Really newer news still gets through.
    file = { ...file, n: live.sim ? Math.floor((Date.now() - file.start) / TICK_MS) : 0, state: live.sim!.save() };
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    for (let i = 0; i < 3500 && live.file!.n !== file.n; i++) { live.run(() => {}); await vi.advanceTimersByTimeAsync(10); }
    expect(live.file!.n).toBe(file.n);
  });
});
