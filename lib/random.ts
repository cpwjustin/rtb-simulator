/**
 * Seeded randomness. Every stochastic choice in the simulator flows through
 * a mulberry32 instance so that a given seed produces an identical request
 * stream and identical background-bidder behavior — strategy comparisons
 * measure strategy, not luck.
 */

export type Rand = () => number;

/** mulberry32: tiny, fast, good-enough 32-bit PRNG. Returns values in [0, 1). */
export function mulberry32(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uniform float in [min, max). */
export function uniform(rand: Rand, min: number, max: number): number {
  return min + rand() * (max - min);
}

/**
 * Pick an index proportionally to `weights`. Weights need not sum to 1.
 * Falls back to the last index to absorb floating-point drift.
 */
export function weightedIndex(rand: Rand, weights: readonly number[]): number {
  let total = 0;
  for (const w of weights) total += w;
  let r = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** Pick an item whose weight is derived via `weightOf`. */
export function weightedChoice<T>(
  rand: Rand,
  items: readonly T[],
  weightOf: (item: T) => number
): T {
  return items[weightedIndex(rand, items.map(weightOf))];
}
