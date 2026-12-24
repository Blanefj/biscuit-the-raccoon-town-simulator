/** Pencil doodles for the diary, one per page, chosen by whatever he most wanted to write about. */
const D: Record<string, string> = {
  bun: 'M12 44c-2-16 12-26 28-26s30 10 28 26c-10 8-46 8-56 0M24 32c4-5 8-6 11-6M36 40c4-6 8-7 12-7M48 30c3-2 6-2 8 0M30 12c-3-4 3-5 0-9M44 12c-3-4 3-5 0-9',
  fish: 'M12 34c10-14 30-16 42-2 4-4 8-8 14-9-3 7-3 13 0 20-6-1-10-4-14-8-12 13-32 12-42-1M23 30l1 1M34 25c4 5 4 11 0 17M46 14c2-3 5-3 6 0M56 9c2-2 4-2 5 0',
  boot: 'M28 10l22 0 0 26c8 3 18 5 18 15l-42 0c-2-14 2-26 2-41M28 18l22 0M26 56l43 0M44 24l6 0M44 30l6 0',
  stars: 'M40 10l6 14 15 1-12 10 4 15-13-8-13 8 4-15-12-10 15-1zM14 14l0 8M10 18l8 0M66 46l0 8M62 50l8 0M14 48l1 1',
  leaf: 'M40 58l0-26M40 32c-16 4-26-6-22-14 4-10 14-8 16-10 8-6 18-2 20 4 10 2 10 14 2 18-6 4-10 2-16 2M34 58l12 0M32 20c3-3 5-3 7 0',
  button: 'M40 12c30 0 30 44 0 44s-30-44 0-44M40 19c20 0 20 30 0 30s-20-30 0-30M35 30l1 1M44 30l1 1M35 39l1 1M44 39l1 1M10 14l4 4M70 14l-4 4',
  key: 'M22 24c12-12 26 6 12 14-12 6-22-6-12-14M37 35l28 16M56 46l-4 7M63 50l-4 7',
  mug: 'M20 24l32 0-3 30-26 0zM52 30c14-2 14 16-1 16M28 18c-3-4 3-6 0-11M36 18c-3-4 3-6 0-11M44 18c-3-4 3-6 0-11',
  book: 'M40 20c-8-6-18-6-28-4l0 34c10-2 20-2 28 4 8-6 18-6 28-4l0-34c-10-2-20-2-28 4zM40 20l0 34M20 26c5-1 9 0 13 2M20 34c5-1 9 0 13 2M47 28c4-2 8-3 13-2M47 36c4-2 8-3 13-2',
  rain: 'M20 34c-12-2-8-16 2-15 2-13 22-14 26-2 14-4 20 14 6 17zM24 42l-3 8M36 42l-3 8M48 42l-3 8M30 52l-2 6M42 52l-2 6',
  heart: 'M40 56c-34-20-28-42-14-42 8 0 12 6 14 11 2-5 6-11 14-11 14 0 20 22-14 42M62 8l4-4M68 16l6-1',
  mushroom: 'M14 36c0-34 52-34 52 0-14 6-38 6-52 0M32 39c0 8-2 12-4 18l24 0c-2-6-4-10-4-18M28 24c3-4 7-2 5 2-2 3-6 2-5-2M46 20c4-3 7 1 4 4-3 2-6-1-4-4M36 46l1 1M44 46l1 1M37 51c2 2 4 2 6 0',
  butterfly: 'M40 22l0 26M40 26c-10-20-30-14-24 2 3 8 14 8 24 4M40 26c10-20 30-14 24 2-3 8-14 8-24 4M40 36c-16 0-20 14-10 17 6 1 9-6 10-12M40 36c16 0 20 14 10 17-6 1-9-6-10-12M40 22c-2-6-5-9-8-10M40 22c2-6 5-9 8-10',
  flower: 'M40 26c-6-16 8-18 6-4 12-10 18 4 4 8 14 4 6 16-4 6 2 14-14 12-8-2-12 8-16-6-4-8-12-6-4-16 6 0M41 30l1 1M42 40c0 8-2 14-2 20M40 52c-6-6-12-5-15-2M40 54c6-5 10-4 13-1',
  sun: 'M26 42c-4-26 32-26 28 0M8 42l64 0M16 50l48 0M26 57l28 0M40 14l0-8M20 22l-6-6M60 22l6-6M14 34l-7-2M66 34l7-2',
  well: 'M18 36l44 0-3 22-38 0zM22 36l0-20M58 36l0-20M12 18l28-14 28 14zM40 18l0 10M35 28l10 0-1 6-8 0zM24 44l10 0M42 44l12 0M28 51l12 0',
  bed: 'M12 56l0-34M12 44l56 0 0 12M12 34c10-6 20-4 22 2 10-6 28-4 34 8M46 22l8 0-8 9 8 0M60 9l6 0-6 7 6 0',
  tail: 'M14 54c6-26 16-42 34-46 16-2 22 10 12 18-10 6-22 12-26 30M24 34l14 8M33 21l12 9M45 10l7 13',
  ghost: 'M22 56c-2-24 0-46 18-46s20 22 18 46l-7-6-6 6-5-6-6 6-5-6zM33 26l1 2M46 26l1 2M37 37c2-3 5-3 7 0',
};
const FOR: Record<string, string> = {
  bun: 'bun', toast: 'bun', cheese: 'bun', bins: 'bun', wash: 'bun', berries: 'leaf', carrot: 'leaf', fish: 'fish', 'fish:2': 'boot', stones: 'sun', sunset: 'sun', watch: 'sun',
  stars: 'stars', telescope: 'stars', fireflies: 'stars', oak: 'leaf', nap: 'bed', doze: 'bed', dig: 'button', 'dig:0': 'leaf', 'dig:2': 'key', cocoa: 'mug', read: 'book', atlas: 'book',
  shelter: 'rain', rainwatch: 'rain', puddles: 'rain', chat: 'heart', explore: 'mushroom', 'explore:0': 'leaf', 'explore:2': 'stars', butterfly: 'butterfly', sniff: 'flower',
  wish: 'well', browse: 'sun', dance: 'tail', tidy: 'tail', ghosts: 'ghost', ponder: 'leaf', invented: 'sun', own: 'stars', heard: 'heart', aimed: 'leaf', rewrote: 'stars', tinker: 'stars', scheme: 'stars', aim: 'leaf', code: 'stars', coded: 'stars', recoded: 'stars', kept: 'stars', debugged: 'button', bug: 'button', stumped: 'button', believes: 'stars', rethinks: 'stars',
};
export function sketch(key: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 80 64');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', D[FOR[key] ?? FOR[key.split(':')[0]!] ?? 'tail']!);
  svg.append(path);
  return svg;
}
