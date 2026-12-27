import {P, match} from 'ts-pattern';

import {between, pick} from '../../core/math.js';
import type {Move, Point} from '../../core/types.js';
import {CRUMB, PINK, RED, TAU, at, ell, poly} from '../../drawing/canvas.js';
import type {DrawProp} from '../../drawing/draw.js';
import {SULK_SECONDS} from '../../settings.js';

const {sin, cos, abs, max, exp, floor} = Math;

export const FEELINGS: Record<'pet' | 'wave' | 'dizzy' | 'splat' | 'sulk' | 'cookie', Move> = {
    pet: {
        time: [1.8, 1.8],
        pose(p, t) {
            p.eyes = 'happy';
            p.blush = 1;
            p.sy = 0.95 + sin(t * 12) * 0.025;
            p.sx = 1.05;
            p.rot = sin(t * 7) * 0.06;
        },
        tick(b) {
            if (b.every(0.2))
                b.puff('heart', between(-45, 45), -85, between(-10, 10), -30, {c: pick([RED, PINK])});
        },
    },
    wave: {
        time: [3, 3],
        pose(p, t) {
            p.aR = 0.86 + sin(t * 13) * 0.14;
            p.rot = -0.05;
            p.eyes = 'happy';
            p.mouth = 'open';
        },
    },
    dizzy: {
        time: [2.4, 2.4],
        pose(p, t) {
            p.eyes = 'dizzy';
            p.mouth = 'o';
            p.rot = sin(t * 5) * 0.13 * (1 - t / 2.6);
            p.aL = p.aR = 0.3;
        },
    },
    splat: {
        time: [2.8, 2.8],
        pose(p, t) {
            match(t)
                .with(P.number.lt(1.1), () => {
                    p.sy = 0.3 + exp(-t * 9) * cos(t * 30) * 0.12;
                    p.sx = 1.5;
                    p.eyes = 'dizzy';
                    p.mouth = 'o';
                    p.aL = p.aR = 0.35;
                })
                .otherwise(() => {
                    const f = t - 1.1;
                    p.sy = 1 - exp(-f * 4) * cos(f * 17) * 0.6;
                    p.sx = 1 + exp(-f * 4) * cos(f * 17) * 0.35;
                    p.eyes = f > 0.7 ? 'happy' : 'dizzy';
                    p.mouth = f > 0.7 ? 'open' : 'o';
                    p.aL = p.aR = 0.5;
                });
        },
        tick(b, t) {
            if (t > 1.7)
                b.once(() => b.say(pick(['I\'m okay!', 'Ten out of ten landing.', 'The floor caught me!']), 2.5));
        },
    },
    sulk: {
        time: [SULK_SECONDS, SULK_SECONDS], ending: 'cool down',
        pose(p, t) {
            p.eyes = 'angry';
            p.mouth = 'frown';
            p.blush = 0.9;
            // Refuses to look at you.
            p.lx = p.lx > 0 ? -1 : 1;
            p.ly = 0;
            match(t)
                .with(P.number.lt(1.6), () => {
                    p.step = t * 26;
                    p.y = abs(sin(t * 13)) * 3;
                    p.aL = p.aR = 0.3 + sin(t * 26) * 0.2;
                })
                .otherwise(() => {
                    p.sit = true;
                    p.aL = p.aR = 0;
                    p.sx = 1.03 + sin(t * 3) * 0.015;
                });
        },
        tick(b) {
            if (b.every(1.4)) {
                for (const d of [-1, 1])
                    b.puff('steam', d * 40, -78, d * 26, -16, {s: 6, life: 0.9});
            }
        },
    },
    cookie: {
        time: [4.6, 4.6], ending: 'forgive',
        start(b) {
            b.say('…is that a cookie?', 1.5);
        },
        pose(p, t) {
            const eating = t > 1.2 && t < 3.6;
            p.sit = true;
            p.aL = p.aR = 0.3;
            p.eyes = t < 1.1 ? 'star' : 'happy';
            p.mouth = eating ? 'chew' : 'open';
            p.sy = 1 + (eating ? sin(t * 22) * 0.02 : 0);
            p.blush = 1;
            p.prop = 'cookie';
        },
        tick(b, t) {
            if (t > 1.3 && t < 3.6 && b.every(0.12))
                b.puff('dot', between(-8, 8), -26, between(-28, 28), between(-45, -10), {c: '#dda15e', g: 190, s: 2, life: 0.7});
            if (t > 3.6)
                b.once(() => {
                    b.say(pick(['Okay. I forgive you.', 'Yum! Friends again.', 'You are the best. Sorry too.']), 3);
                    for (let i = 0; i < 6; i++)
                        b.puff('heart', between(-45, 45), between(-90, -60), between(-14, 14), -30, {c: pick([RED, PINK])});
                });
        },
    },
};

const COOKIE_BITES = [[10, -6], [-8, -8], [2, 6]];

export const COOKIE_PROP: Record<'cookie', DrawProp> = {
    cookie(a, p) {
        const eaten = max(0, floor((p.at - 0.6) / 0.75));
        if (eaten > 3)
            return;
        const bites = COOKIE_BITES.slice(0, eaten);
        const disc = (c: string, R: number) => poly(c, ...Array.from({length: 48}, (_, i): Point => {
            const n = i / 48 * TAU;
            let r = R;
            while (r > 1 && bites.some(b => Math.hypot(cos(n) * r - b[0], sin(n) * r - b[1]) < 9))
                r--;
            return [cos(n) * r, sin(n) * r];
        }));
        at(0, a.my + 14, 0, 1, () => {
            disc('#a86a32', 15.5);
            disc(CRUMB, 13.5);
            for (const [x, y] of [[-6, 3], [3, -3], [6, 6], [-3, -7], [0, 9]]) {
                if (!bites.some(b => Math.hypot(x - b[0], y - b[1]) < 11))
                    ell(x, y, 2.3, 2.1, '#5a2d18');
            }
        });
    },
};
