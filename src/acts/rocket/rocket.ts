import {P, match} from 'ts-pattern';

import {between, clamp, ease, pick} from '../../core/math.js';
import type {Move} from '../../core/types.js';
import {GOLD} from '../../drawing/canvas.js';

const {sin} = Math;

export const ROCKET_SEAT = 61;  // how high Mochi stands behind the rocket's window
const TINY = 0.48;             // Mochi's size in there

export const ROCKET: Record<'build' | 'rocket', Move> = {
    build: {
        time: [3.8, 3.8], ending: 'launch',
        start(b) {
            b.say(pick(['Rocket time!', 'I built this myself!', 'To the moon!']), 2);
        },
        pose(p, t) {
            const hop = clamp((t - 2.1) / 0.6, 0, 1);
            p.rocket = clamp((t - 0.4) / 1.5, 0, 1);
            p.x = -50 * ease(t / 0.4) * (1 - ease(hop));
            p.lift = ROCKET_SEAT * hop + 4 * 30 * hop * (1 - hop);
            p.grow = 1 + (TINY - 1) * ease(hop); // Shrinks on the way in.
            p.aboard = hop === 1;
            match(t)
                .with(P.number.lt(2.1), () => {
                    p.lx = 1;
                    p.aR = 0.5 + sin(t * 18) * 0.3;
                    p.y = 0;
                })
                .otherwise(() => {
                    p.aL = p.aR = 0.85;
                    p.eyes = 'happy';
                    p.mouth = 'open';
                });
            p.flame = clamp((t - 3) / 0.7, 0, 1);
            p.tilt = t > 3 ? sin(t * 45) * 0.02 : 0;
        },
        tick(b, t) {
            if (t > 0.4 && t < 1.9 && b.every(0.25))
                b.puff('star', between(-30, 40), between(-70, -20), between(-40, 40), -40, {c: GOLD, s: 4, life: 0.7});
            if (t > 2.7)
                b.once(() => b.say('3… 2… 1…', 1.1));
            if (t > 3 && b.every(0.1))
                b.puff('steam', between(-20, 20), -4, between(-60, 60), -4, {s: 7, life: 0.8});
        },
    },
    // Pops at a random moment, see character.js.
    rocket: {
        time: [5, 11], motion: 'rocket',
        start(b) {
            b.say(pick(['Wheee!', 'Blast off!', 'Look, no hands!']), 2);
        },
        pose(p, t) {
            p.rocket = p.flame = 1;
            p.aboard = true;
            p.grow = TINY;
            // Bobs behind the glass, leaning over to see more, and waves now and then.
            p.lift = ROCKET_SEAT + sin(t * 3.4) * 2;
            p.x = sin(t * 1.3) * 6;
            p.rot = sin(t * 1.3) * 0.12;
            p.aL = 0.45;
            p.aR = t % 4 > 2.6 ? 0.9 + sin(t * 16) * 0.12 : 0.45;
            p.eyes = t % 4 > 2.6 ? 'happy' : 'open';
            p.mouth = t % 4 > 2.6 ? 'open' : 'smile';
        },
        tick(b) {
            if (b.every(0.09))
                b.puff('steam', between(-8, 8), 0, between(-14, 14), 30, {s: 6, life: 0.7});
        },
    },
};
