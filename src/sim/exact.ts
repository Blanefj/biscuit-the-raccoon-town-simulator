/**
 * Every page works out his life for itself, so the same sum must give the same answer to the last digit everywhere.
 * Browsers are free to round Math.sin, exp, atan2 and hypot differently. They are not free with + - * / and sqrt,
 * so these are built from nothing else. A test keeps the other kind out of src/sim.
 */
export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y);

export function exp(x: number): number {
  if (x < -700) return 0;
  const k = Math.round(x / Math.LN2);
  const r = x - k * Math.LN2;
  let sum = 1;
  for (let i = 16; i > 0; i--) sum = 1 + (r / i) * sum;
  for (let i = 0; i < k; i++) sum *= 2;
  for (let i = 0; i > k; i--) sum /= 2;
  return sum;
}

export function sin(x: number): number {
  const r = x - Math.round(x / (2 * Math.PI)) * 2 * Math.PI;
  let sum = 1;
  for (let i = 26; i > 0; i -= 2) sum = 1 - ((r * r) / (i * (i + 1))) * sum;
  return r * sum;
}
export const cos = (x: number): number => sin(x + Math.PI / 2);

function atan(x: number): number {
  if (x < 0) return -atan(-x);
  if (x > 1) return Math.PI / 2 - atan(1 / x);
  // Halve the angle twice, so that the series settles quickly.
  const a = x / (1 + Math.sqrt(1 + x * x));
  const b = a / (1 + Math.sqrt(1 + a * a));
  let sum = 0;
  for (let i = 25; i > 0; i -= 2) sum = 1 / i - b * b * sum;
  return 4 * b * sum;
}
export function atan2(y: number, x: number): number {
  if (x > 0) return atan(y / x);
  if (x < 0) return atan(y / x) + (y < 0 ? -Math.PI : Math.PI);
  return y > 0 ? Math.PI / 2 : y < 0 ? -Math.PI / 2 : 0;
}

function ln(x: number): number {
  let k = 0;
  while (x > 1.5) { x /= 2; k++; }
  while (x < 0.75) { x *= 2; k--; }
  const a = (x - 1) / (x + 1);
  let sum = 0;
  for (let i = 27; i > 0; i -= 2) sum = 1 / i + a * a * sum;
  return k * Math.LN2 + 2 * a * sum;
}
/** For x of 0 or more. */
export const pow = (x: number, y: number): number => (x > 0 ? exp(y * ln(x)) : 0);
