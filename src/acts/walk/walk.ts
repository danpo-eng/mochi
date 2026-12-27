import {clamp, pick} from '../../core/math.js';
import type {Move, Pose} from '../../core/types.js';
import {GOLD, INK, VIOLET, ell, line} from '../../drawing/canvas.js';
import type {DrawProp} from '../../drawing/draw.js';

const {sin, cos, abs, min, exp} = Math;

export function strut(p: Pose, s: number, b: {dir: number}): void {
    p.step = s;
    p.stride = b.dir;
    // Waddles from one foot to the other.
    p.y = abs(sin(s)) * 4;
    p.rot = sin(s) * 0.075;
    p.sy = 1 - abs(cos(s)) * 0.035;
    p.lx = b.dir;
    p.ly = 0;
    p.aL = 0.15 + sin(s) * 0.12;
    p.aR = 0.15 - sin(s) * 0.12;
}

export const WALK: Record<'walk' | 'skate' | 'hop', Move> = {
    walk: {
        time: [60, 60], motion: 'travel',
        pose(p, t, k, b) {
            strut(p, t * clamp(b.speed / 5, 8, 20), b);
        },
    },
    skate: {
        time: [30, 30], motion: 'travel',
        start(b) {
            b.say(pick(['Cowabunga!', 'Coming through!', 'No brakes!']), 2);
        },
        pose(p, t, k, b) {
            p.y = 12;
            p.rot = -b.dir * 0.12 + sin(t * 4) * 0.05;
            p.lx = b.dir;
            p.aL = p.aR = 0.6 + sin(t * 6) * 0.15;
            p.eyes = t % 3 > 2 ? 'happy' : 'open';
            p.mouth = 'open';
            p.prop = 'skate';
        },
        tick(b) {
            if (b.every(0.18))
                b.puff('steam', -b.dir * 42, 8, -b.dir * 20, -6, {s: 4, life: 0.5});
        },
    },
    hop: {
        time: [0.9, 0.9],
        pose(p, t, k, b) {
            const f = min(1, t / 0.55);
            p.y = 4 * 34 * f * (1 - f);
            p.sy = t < 0.55 ? 1.07 : 1 - exp(-(t - 0.55) * 9) * 0.2;
            p.sx = 2 - p.sy;
            p.aL = p.aR = 0.75;
            p.eyes = b.loved ? 'heart' : 'wide';
            p.mouth = 'open';
        },
    },
};

export const SKATE_PROP: Record<'skate', DrawProp> = {
    skate() {
        line(5, VIOLET, -46, -1, -38, 3.5, -28, 3.5);
        line(5, VIOLET, -28, 3.5, 28, 3.5);
        line(5, VIOLET, 28, 3.5, 38, 3.5, 46, -1);
        for (const x of [-25, 25]) {
            ell(x, 8, 4.6, 4.6, GOLD);
            ell(x, 8, 1.6, 1.6, INK);
        }
    },
};
