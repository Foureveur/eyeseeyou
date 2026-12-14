// Fixed simulation time, independent of RAF, webcam cadence and hardware transport.
export const HZ = 240;
export const DT = 1 / HZ;
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const value = (x, fallback = 0, lo = 0, hi = 1) =>
  Number.isFinite(x) ? clamp(x, lo, hi) : fallback;
export const axis = x => value(x, 0, -1, 1);
export const follow = (x, target, tau) => x + (target - x) * (-Math.expm1(-DT / tau));
export const ease = u => u * u * (3 - 2 * u);

// Mulberry32. Split streams so e.g. changing the blink rate doesn't reseed a scan.
export function stream(seed) {
  let s = seed >>> 0;
  return (a = 0, b = 1) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return a + (b - a) * ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
