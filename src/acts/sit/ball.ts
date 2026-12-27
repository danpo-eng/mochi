// Throwing a ball from hand to hand.
import {lerp} from '../../core/math.js';
import type {Move} from '../../core/types.js';
import {WHITE, ell, line} from '../../drawing/canvas.js';
import type {DrawProp} from '../../drawing/draw.js';

const {sin, PI} = Math;

const THROW_SECONDS = 0.9;

// Where the ball is between two hands: side runs from -1 (left) to 1 (right), up from 0 to 1.
function ballAt(t: number): {side: number, up: number} {
    const n = Math.floor(t / THROW_SECONDS), k = t / THROW_SECONDS - n;
    const direction = n % 2 ? -1 : 1;
    return {side: direction * (2 * k - 1), up: 4 * k * (1 - k)};
}

export const BALL: Record<'ball', Move> = {
    ball: {
        time: [12, 22],
        pose(p, t) {
            const {side, up} = ballAt(t);
            p.sit = true;
            p.prop = 'ball';
            // The hand that throws or catches moves along, and the eyes follow the ball.
            p.aL = 0.45 + (side < 0 ? (1 - up) * 0.15 : 0);
            p.aR = 0.45 + (side > 0 ? (1 - up) * 0.15 : 0);
            p.lx = side * 0.9;
            p.ly = 0.3 - up * 1.2;
            p.rot = side * 0.04;
            p.kick = sin(t * PI / THROW_SECONDS) * 2;
            p.mouth = up > 0.6 ? 'open' : 'smile';
        },
    },
};

export const BALL_PROP: Record<'ball', DrawProp> = {
    ball(a, p) {
        const {side, up} = ballAt(p.at);
        const x = lerp(a.L[0], a.R[0], (side + 1) / 2), y = lerp(a.L[1], a.R[1], (side + 1) / 2) - 10 - up * 58;
        ell(x, y, 9.5, 9.5, '#3fa7e0');
        line(3, WHITE, x - 8.5, y + 2, x, y + 5, x + 8.5, y + 2);
        ell(x - 3, y - 4, 2.6, 1.8, WHITE, -0.5);
    },
};
