/** Mulberry32 seeded PRNG — deterministic and seedable. */
export class RNG {
  private s: number;

  constructor(seed: number = 0xCAFEBABE) {
    this.s = seed >>> 0;
  }

  next(): number {
    this.s = (this.s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), this.s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  }

  range(a: number, b: number): number {
    return a + this.next() * (b - a);
  }

  reseed(s: number): void {
    this.s = s >>> 0;
  }
}
