/** Keeps thought bubbles off one another. */
export type Side = 'own' | 'up' | 'left' | 'right';
/** Where a bubble would like to be: centred on `x` with its underside at `y`. */
export interface Box { x: number; y: number; w: number; h: number; side: Side }
/** Room for the little dots under a bubble, so that they stay clear too. */
const GAP = 8;

const hit = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + GAP && a.y > b.y - b.h - GAP && b.y > a.y - a.h - GAP;

/**
 * The first keeps its place and each one after moves as little as it can: up, or off to one side. It leans to
 * the side it took last time, so that two animals walking together don't make it hop about.
 */
export function settle(boxes: readonly Box[], width: number): Box[] {
  const done: Box[] = [];
  for (const want of boxes) {
    const inside = (b: Box): boolean => b.x - b.w / 2 >= 4 && b.x + b.w / 2 <= width - 4 && b.y - b.h >= 4;
    const tries: Box[] = [{ ...want, side: 'own' }];
    for (const o of done) {
      tries.push({ ...want, y: o.y - o.h - GAP, side: 'up' });
      for (const side of ['left', 'right'] as const) {
        const x = o.x + (side === 'left' ? -1 : 1) * ((o.w + want.w) / 2 + GAP);
        tries.push({ ...want, x, side }, { ...want, x, y: o.y, side });
      }
    }
    // With a crowd, one move may not be enough: go up past everything.
    if (done.length) tries.push({ ...want, y: Math.min(...done.map((o) => o.y - o.h)) - GAP, side: 'up' });
    const cost = (b: Box): number => Math.abs(b.x - want.x) * 1.4 + Math.abs(b.y - want.y) - (b.side === want.side ? 30 : 0);
    const free = tries.filter((b) => !done.some((o) => hit(b, o)));
    const fit = free.filter(inside);
    const from = fit.length ? fit : free.length ? free : tries;
    done.push(from.reduce((a, b) => (cost(b) < cost(a) ? b : a)));
  }
  return done;
}
