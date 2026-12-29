import type { Season } from '../sim/calendar';

/** One limited palette for the whole village. Shades are mixed from these, never invented on the spot. */
export const C = {
  ink: 0x3a2f45,
  grass: 0xa3b86c, grassLight: 0xb7c77f, grassDark: 0x87a25c,
  leaf: 0x6d9159, leafLight: 0x8fae62, leafDark: 0x4d7355, pine: 0x47705f,
  path: 0xe6cb97, pathEdge: 0xc9ac75, pathLight: 0xf1dcae,
  water: 0x6fb0b0, waterDeep: 0x4f9099, waterLight: 0xa9d6cb,
  wall: 0xf4dfb8, wallShade: 0xdcbf93, timber: 0x8a5d49, timberDark: 0x62434a,
  red: 0xd0533f, redDark: 0xa53e3f, mustard: 0xe2a53d, mustardDark: 0xba7f34,
  plum: 0x6a5b86, plumDark: 0x4c4468, moss: 0x6f8c55, mossDark: 0x536f4b,
  stone: 0xb9b0a6, stoneDark: 0x8f8689, cream: 0xfaedd2, pink: 0xe9998d, window: 0xffd98a,
} as const;
export type Palette = Record<keyof typeof C, number>;

/** The same town at other times of the year. Only what grows changes colour. */
export const YEAR: Record<Season, Palette> = {
  spring: { ...C, grass: 0xaac56c, grassLight: 0xc3d684, grassDark: 0x8bae5a, leaf: 0x86ad5c, leafLight: 0xaccb74, leafDark: 0x638c56 },
  summer: C,
  autumn: { ...C, grass: 0xb0ac66, grassLight: 0xc6bd7a, grassDark: 0x938f55, leaf: 0x9a7f45, leafLight: 0xbf9a4e, leafDark: 0x75603c },
  winter: { ...C, grass: 0xa2aa86, grassLight: 0xb6bb9b, grassDark: 0x8a9576, leaf: 0x7f8a68, leafLight: 0x9da57f, leafDark: 0x5f6f5a, water: 0x7fb0ba, waterDeep: 0x5f8f9f, waterLight: 0xc4dfe0 },
};
/** Under snow. */
export const WHITE: Palette = {
  ...YEAR.winter, grass: 0xe9eef3, grassLight: 0xf8fafc, grassDark: 0xd2dce7, leaf: 0xb7c3c6, leafLight: 0xdfe7ec, leafDark: 0xaab8bf,
  path: 0xe4dfd6, pathEdge: 0xcfd3d8, pathLight: 0xf1eee8, wallShade: 0xd9d6d2, water: 0x92bcc8, waterDeep: 0x6c9cac, waterLight: 0xdcecee,
};
/** What the leaves do in autumn: each tree goes its own way. */
export const TURNED = [0xd9893a, 0xc8553a, 0xe0ad45, 0xb8683a] as const;
export const BLOSSOM = { dark: 0xd98d9c, base: 0xf2b8c0, light: 0xfde6e6 } as const;

export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
