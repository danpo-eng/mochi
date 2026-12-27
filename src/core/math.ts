export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
export const between = (a: number, b: number): number => a + Math.random() * (b - a);
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// 0 to 1, starting and stopping gently.
export const ease = (k: number): number => {
    k = clamp(k, 0, 1);
    return k * k * (3 - 2 * k);
};

export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
