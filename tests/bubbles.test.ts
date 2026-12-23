import { describe, expect, it } from 'vitest';
import { settle, type Box } from '../src/ui/bubbles';

const box = (x: number, y: number, w = 180): Box => ({ x, y, w, h: 44, side: 'own' });
const clash = (all: Box[]): boolean => all.some((a, i) => all.slice(i + 1).some((b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y > b.y - b.h && b.y > a.y - a.h));

describe('thought bubbles', () => {
  it('leaves them alone when there is room, and always leaves the first', () => {
    const far = [box(200, 300), box(600, 300)];
    expect(settle(far, 1000)).toEqual(far);
    expect(settle([box(500, 400), box(505, 402)], 1000)[0]).toEqual(box(500, 400));
  });
  it('keeps a crowd apart and on the screen, on a desktop or a phone', () => {
    for (const width of [1200, 390]) {
      const got = settle([box(200, 400), box(205, 398), box(190, 405), box(215, 400)], width);
      expect(clash(got)).toBe(false);
      for (const b of got) expect(b.x - b.w / 2 >= 0 && b.x + b.w / 2 <= width && b.y - b.h >= 0).toBe(true);
    }
  });
  it('stays on the side it chose while the others shift a little', () => {
    const first = settle([box(500, 400), box(540, 396)], 1000)[1]!;
    const later = settle([box(500, 400), { ...box(538, 397), side: first.side }], 1000)[1]!;
    expect(later.side).toBe(first.side);
  });
});
