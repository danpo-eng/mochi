// Mochi's colour and outfit, as set with "mochi color" and "mochi wear".
import type {Outfit, Who} from '../core/types.js';
import {BLUE, CORAL, GOLD, RED, TAU, WHITE, at, box, cr, ell, fill, line, mix, rgb, oval, poly, stroke} from '../drawing/canvas.js';
import type {Anchors} from '../drawing/cast.js';

const {sin, cos, PI} = Math;
export let mochiTones = CORAL;
let mochiOutfit: Outfit = 'none';
const isOutfit = (name: string): name is Outfit => name in WEAR;

export function setMochiOutfit(name: string): void {
    mochiOutfit = isOutfit(name) ? name : 'none';
}

// Null goes back to coral.
export function setMochiColor(hex: string | null): void {
    if (!hex) {
        mochiTones = CORAL;
        return;
    }
    // The face is drawn in dark ink, so a very dark body is made lighter.
    const [r, g, b] = rgb(hex);
    const bright = 0.3 * r + 0.59 * g + 0.11 * b;
    const body = bright < 0.35 ? mix(hex, WHITE, (0.35 - bright) / (1 - bright)) : hex;
    mochiTones = [body, mix(body, WHITE, 0.35), mix(body, '#5a2038', 0.26)];
}

const WEAR: Record<Outfit, (a: Anchors, t: number) => void> = {
    none() {},
    phones(a) {
        const ear = a.top + 36;
        oval(0, ear, 50, 41, 0, PI, TAU);
        stroke(5.5, BLUE);
        for (const d of [-1, 1]) {
            box(49 * d - 6.5, ear - 12, 13, 25, 6.4, BLUE);
            box(49 * d - (d < 0 ? 6.5 : -1.5), ear - 8, 5, 17, 2.4, '#7f92ea');
        }
    },
    party(a, t) {
        at(9, a.top + 5, 0.16, 1, () => {
            poly('#3fa7e0', [-15, 0], [0, 3], [15, 0], [0, -34]);
            line(4, GOLD, -10, -7, 10, -12);
            line(4, GOLD, -5, -19, 5, -22);
            for (let i = 0; i < 7; i++)
                line(3.4, RED, 0, -34, cos(i / 7 * TAU + t) * 6, -34 + sin(i / 7 * TAU + t) * 6);
        });
    },
    beanie(a, t) {
        const y = a.top + 11;
        cr.newPath();
        cr.moveTo(-35, y);
        cr.curveTo(-35, y - 33, 35, y - 33, 35, y);
        cr.closePath();
        fill(BLUE);
        box(-39, y - 7, 78, 13, 6.4, WHITE);
        for (let x = -31; x < 35; x += 9)
            line(1.6, '#c9d4f5', x, y - 3, x, y + 2);
        ell(sin(t * 3) * 1.5, y - 28, 8.5, 8.5, WHITE);
    },
    flower(a) {
        at(-26, a.top + 9, -0.2, 1, () => {
            for (const [r, s, c] of [[7.5, 6.5, WHITE], [7, 3.5, '#ffd9e2']] as [number, number, string][]) {
                for (let i = 0; i < 5; i++)
                    ell(cos(i / 5 * TAU - PI / 2) * r, sin(i / 5 * TAU - PI / 2) * r, s, s, c);
            }
            ell(0, 0, 5, 5, GOLD);
        });
    },
};

export function dress(who: Who, a: Anchors, t: number): void {
    WEAR[who === 'mochi' ? mochiOutfit : 'none'](a, t);
}
