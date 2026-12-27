import type {Pose} from '../../core/types.js';
import {GOLD, RED, WHITE, at, cr, ell, faded, fill, line, oval} from '../../drawing/canvas.js';

const {sin, min, max, PI} = Math;

const WINDOW = {y: -86, r: 27};

// Mochi's homemade rocket. It stands on its fins, and p.rocket runs from 0 to 1 while it is built.
export function drawRocket(p: Pose): void {
    const part = (from: number) => min(1, max(0, (p.rocket - from) * 4));
    const grow = (k: number, fn: () => void) => k > 0 && at(0, -4, 0, k * (1 + sin(k * PI) * 0.25), () => {
        cr.translate(0, 4);
        fn();
    });
    if (p.flame > 0) {
        at(0, -20, PI, p.flame, () => {
            flame(29 + sin(p.t * 31) * 3, 17, '#ff9a3c', p.t, 0);
            flame(18 + sin(p.t * 37) * 2, 9, '#ffe27a', p.t, 2);
        });
    }
    grow(part(0.25), () => {
        for (const d of [-1, 1]) {
            cr.newPath();
            cr.moveTo(36 * d, -62);
            cr.curveTo(62 * d, -50, 68 * d, -24, 62 * d, -2);
            cr.curveTo(52 * d, -13, 40 * d, -18, 22 * d, -19);
            cr.closePath();
            fill(RED);
        }
    });
    grow(part(0), () => {
        const hull = () => {
            cr.newPath();
            cr.moveTo(0, -160);
            cr.curveTo(30, -142, 46, -112, 44, -74);
            cr.curveTo(43, -48, 36, -28, 25, -17);
            cr.curveTo(10, -13, -10, -13, -25, -17);
            cr.curveTo(-36, -28, -43, -48, -44, -74);
            cr.curveTo(-46, -112, -30, -142, 0, -160);
            cr.closePath();
        };
        hull();
        fill('#dfe4f2');
        cr.save();
        hull();
        cr.clip();
        ell(-7, -84, 42, 78, WHITE);
        // The tip and a stripe near the bottom.
        ell(0, -166, 52, 42, RED);
        line(7, RED, -50, -40, 0, -30, 50, -40);
        cr.restore();
    });
    grow(part(0.5), () => {
        ell(0, WINDOW.y, WINDOW.r + 5, WINDOW.r + 5, GOLD);
        ell(0, WINDOW.y, WINDOW.r, WINDOW.r, '#2f4a7d');
        for (const [x, y, s] of [[-15, -100, 1.6], [14, -103, 1.2], [18, -84, 1.5]])
            ell(x, y, s, s, '#fff3c4');
    });
}

// Whatever is behind the window, with light on the glass.
export function throughWindow(inside: () => void): void {
    cr.save();
    oval(0, WINDOW.y, WINDOW.r, WINDOW.r);
    cr.clip();
    inside();
    faded(0.35, () => ell(-13, WINDOW.y - 14, 10, 5, WHITE, -0.7));
    cr.restore();
}

function flame(h: number, w: number, c: string, t: number, n: number): void {
    const lean = sin(t * 9 + n) * 3;
    cr.newPath();
    cr.moveTo(0, 0);
    cr.curveTo(-w * 1.3, -2, -w, -h * 0.5, lean, -h);
    cr.curveTo(w, -h * 0.5, w * 1.3, -2, 0, 0);
    fill(c);
}
