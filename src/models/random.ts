/**
 * Seeded pseudo-random numbers shared by the stochastic models (convection's initial
 * perturbation, the replicator arena). Pure: each generator's state lives in its closure,
 * so the same seed always gives the same sequence.
 */

/**
 * mulberry32: a small, fast, seeded PRNG returning numbers in [0, 1).
 * @param seed any number; it is reduced to an unsigned 32-bit integer.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
