import {between, pick} from '../../core/math.js';
import type {Move} from '../../core/types.js';
import {NOTES} from '../friends/together.js';

const {sin, PI} = Math;

export const SIT: Record<'idle' | 'sit', Move> = {
    idle: {time: [4, 10], calm: true, quiet: true, pose() {}},
    sit: {
        time: [25, 70], calm: true, quiet: true,
        pose(p, t) {
            const c = t % 16;
            p.sit = true;
            p.kick = c < 7 ? sin(t * 3) * 2 : 0;
            if (c > 9 && c < 12) {
                p.rot = sin((c - 9) / 3 * PI) * 0.12;
                p.eyes = 'happy';
            }
            if (c > 13) {
                p.rot = sin(t * 2.5) * 0.05;
                p.eyes = 'happy';
                p.mouth = 'o';
            }
        },
        tick(b, t) {
            if (t % 16 > 13 && b.every(1))
                b.puff('note', between(-45, 45), -92, between(-6, 6), -20, {c: pick(NOTES)});
        },
    },
};
