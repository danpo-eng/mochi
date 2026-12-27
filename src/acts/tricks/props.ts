import Cairo from 'cairo';
import {lerp} from '../../core/math.js';
import type {Pose} from '../../core/types.js';
import {FUN, GOLD, RED, VIOLET, WHITE, at, cr, ell, faded, heart, line, oval, poly, stroke} from '../../drawing/canvas.js';
import type {DrawProp} from '../../drawing/draw.js';

const {sin, min, max, floor, PI} = Math;

export const TRICK_PROPS: Record<'hug' | 'juggle' | 'party' | 'bubbles', DrawProp> = {
    hug(a, p) {
        const s = (p.grow - 1) * 2;
        if (s > 0.05)
            heart(0, a.my + 20, 17 * s * (1 + sin(p.t * 7) * 0.07), RED);
    },
    juggle(a, p) {
        for (let i = 0; i < 3; i++) {
            const s = p.at / 0.55 + i * 2 / 3, n = floor(s), f = s - n;
            const x = lerp(a.L[0], a.R[0], n % 2 ? 1 - f : f);
            const y = a.L[1] - 9 - 4 * 82 * f * (1 - f);
            ell(x, y, 8, 8, FUN[i]);
            faded(0.65, () => ell(x - 2.5, y - 3, 2.4, 1.8, WHITE));
        }
    },
    party(a) {
        at(a.R[0] + 3, a.R[1] - 4, 0.55, 1, () => {
            poly(VIOLET, [0, 12], [-10, -12], [10, -12]);
            line(4, GOLD, -5, -3, 5, -3);
            ell(0, -13, 10, 3, '#5f45ae');
        });
    },
    bubbles(a) {
        const [x, y] = a.R;
        line(2.6, VIOLET, x, y + 4, x + 4, y - 13);
        oval(x + 6, y - 20, 7, 7);
        stroke(2.6, VIOLET);
    },
};

export function drawRainbow(p: Pose): void {
    const grown = min(1, p.at / 1.5), left = min(1, max(0, (1 - p.k) * 5));
    if (grown <= 0)
        return;
    cr.setLineCap(Cairo.LineCap.BUTT);
    faded(left, () => [RED, '#ff9a3c', '#ffd84a', '#5cc98a', '#3fa7e0', VIOLET].forEach((c, i) => {
        oval(0, p.y, 112 - i * 6, 112 - i * 6, 0, PI, PI + PI * grown);
        stroke(6.4, c);
    }));
    cr.setLineCap(Cairo.LineCap.ROUND);
}
