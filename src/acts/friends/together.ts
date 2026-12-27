// What Mochi and the friends do at the same time. The visit decides when these end.
import {between, pick} from '../../core/math.js';
import type {Move, Pose} from '../../core/types.js';
import {FUN} from '../../drawing/canvas.js';

const {sin, cos, abs} = Math;

export const NOTES = FUN.slice(0, 4);

export function laugh(p: Pose, t: number): void {
    p.eyes = 'happy';
    p.mouth = 'open';
    p.y = abs(sin(t * 13)) * 5;
    p.rot = sin(t * 13) * 0.05;
    p.aL = p.aR = 0.4;
}

// Follows the shared clock, so everybody dances in step.
export function groove(p: Pose): void {
    const b = p.t * 6.2;
    p.rot = sin(b) * 0.14;
    p.y = abs(sin(b)) * 10;
    p.sy = 1 - abs(cos(b)) * 0.1;
    p.sx = 1 + abs(cos(b)) * 0.07;
    p.aL = 0.5 + sin(b) * 0.45;
    p.aR = 0.5 - sin(b) * 0.45;
    p.eyes = 'happy';
    p.mouth = 'open';
    p.step = b;
}

export const TOGETHER: Record<'ready' | 'toss' | 'groove' | 'laugh', Move> = {
    // Used when friends are over. The show decides when these end.
    ready: {
        time: [60, 60],
        pose(p, t) {
            p.aL = p.aR = 0.55 + sin(t * 6) * 0.06;
            p.y = abs(sin(t * 5)) * 2;
            p.mouth = 'open';
        },
    },
    toss: {
        time: [0.5, 0.5], next: 'ready',
        pose(p, t, k) {
            p.y = 4 * 16 * k * (1 - k);
            p.aL = p.aR = 1;
            p.eyes = 'happy';
            p.mouth = 'open';
        },
    },
    groove: {
        time: [60, 60],
        pose: groove,
        tick(b) {
            if (b.every(0.8))
                b.puff('note', between(-40, 40), -92, between(-8, 8), -30, {c: pick(NOTES)});
        },
    },
    laugh: {
        time: [2, 2],
        pose: laugh,
    },
};
