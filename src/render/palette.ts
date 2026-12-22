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

export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
