// Tricks that need to get somewhere first, see character.ts.
import {ease, pick} from '../../core/math.js';
import type {Move} from '../../core/types.js';

const {sin, abs, min, max} = Math;

export const STUNTS: Record<'hang' | 'peek', Move> = {
    hang: {
        time: [9, 15], ending: 'fall',
        start(b) {
            b.say(pick(['I\'m a bat!', 'You look funny upside down.', 'Hello from up here!']), 3);
        },
        pose(p, t, k) {
            const slipping = k > 0.8;
            p.hang = true;
            p.dangle = 1;
            p.rot = slipping ? sin(t * 30) * 0.04 : sin(t * 2.4) * 0.28 * min(1, t);
            // Gravity pulls the arms towards the ground, which is up for an upside-down body.
            p.aL = p.aR = slipping ? 0.8 + sin(t * 30) * 0.2 : 0.75;
            p.eyes = slipping ? 'wide' : t % 4 > 2.8 ? 'happy' : 'open';
            p.mouth = slipping ? 'o' : 'open';
            p.lx = -p.lx;
            p.ly = -p.ly;
        },
        tick(b, t) {
            if (t > b.length * 0.8)
                b.once(() => b.say(pick(['Uh-oh…', 'Slipping… slipping…', 'Oh no oh no oh no']), 2));
        },
    },
    peek: {
        time: [7, 7],
        pose(p, t, k, b) {
            // Slides out of the screen, peeks back twice, then hops in.
            const out = b.dir * 118;
            const hidden = ease(t / 0.8) - ease((t - 1.8) / 0.4) * 0.42 + ease((t - 3) / 0.25) * 0.42 -
                ease((t - 4.6) / 0.3);
            p.x = out * hidden;
            p.y = t > 4.6 ? abs(sin((t - 4.6) * 6)) * 12 * max(0, 1 - (t - 4.6) / 1.6) : 0;
            p.lx = -b.dir;
            p.rot = -b.dir * 0.2 * (hidden > 0.3 && hidden < 0.8 ? 1 : 0);
            p.eyes = t > 4.6 ? 'happy' : 'open';
            p.mouth = t > 4.6 ? 'open' : 'smile';
            p.aL = p.aR = t > 4.6 ? 0.9 : 0.4;
        },
        tick(b, t) {
            if (t > 4.6)
                b.once(() => b.say('Peekaboo!', 2));
        },
    },
};
