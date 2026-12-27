import {P, match} from 'ts-pattern';

import type {Character} from '../../core/character.js';
import {between, clamp, ease, pick} from '../../core/math.js';
import type {Move, Pose} from '../../core/types.js';

const {sin, min, PI} = Math;

const BED_HEIGHT = 12;

function yawn(p: Pose, k: number): void {
    const e = sin(k * PI);
    p.sit = true;
    p.eyes = 'shut';
    p.mouth = k > 0.12 && k < 0.85 ? 'yawn' : 'smile';
    p.sy = 1 + e * 0.07;
    p.aL = p.aR = 0.12 + e * 0.75;
}

function snooze(p: Pose, t: number): void {
    const e = ease(t);
    p.sit = true;
    p.sy = 1 - e * 0.13 + sin(t * 1.6) * 0.03;
    p.sx = 1 + e * 0.07 - sin(t * 1.6) * 0.018;
    p.eyes = 'shut';
    p.aL = p.aR = 0;
    p.rot = e * 0.05;
    p.prop = 'sleep';
}

function snore(b: Character, t: number): void {
    if (t > 1.2 && b.every(1.8))
        b.puff('z', 40, -92, 9, -14, {s: between(10, 16), life: 3});
}

// Mochi pulls up a bed, hops in and yawns.
function goToBed(p: Pose, t: number): void {
    match(t)
        .with(P.number.lt(1.1), () => {
            p.lx = 1;
            p.aR = 0.45 + sin(t * 14) * 0.12;
            p.rot = -0.05;
        })
        .with(P.number.lt(1.7), () => {
            const k = (t - 1.1) / 0.6;
            p.y = BED_HEIGHT * k + 4 * 24 * k * (1 - k);
            p.aL = p.aR = 0.8;
            p.eyes = 'happy';
        })
        .otherwise(() => {
            yawn(p, min(1, (t - 1.7) / 2.4));
            p.y = BED_HEIGHT;
        });
}

function stretch(p: Pose, k: number): void {
    const e = sin(k * PI);
    p.sy = 1 + e * 0.13;
    p.sx = 1 - e * 0.06;
    p.aL = p.aR = 0.12 + e * 0.85;
    p.eyes = 'happy';
}

function leaveBed(p: Pose, t: number): void {
    const k = clamp((t - 1.7) / 0.6, 0, 1);
    stretch(p, min(1, t / 1.6));
    p.y = BED_HEIGHT * (1 - k) + 4 * 20 * k * (1 - k);
}

export const SLEEP: Record<'bedtime' | 'night' | 'morning', Move> = {
    // At night Mochi stays in bed until morning, or until asked to play from the terminal.
    bedtime: {
        time: [4.4, 4.4], next: 'night',
        start(b) {
            b.say(pick(['Bedtime. Good night!', 'So sleepy…', 'Night night!']), 2.6);
        },
        pose: goToBed,
    },
    night: {
        time: [1e6, 1e6], calm: true,
        pose(p, t) {
            snooze(p, t);
            p.y = BED_HEIGHT;
        },
        tick: snore,
    },
    morning: {
        time: [2.6, 2.6],
        start(b) {
            b.say(pick(['Good morning!', 'Morning! I dreamed of cookies.', 'What a good sleep!']), 3);
        },
        pose: leaveBed,
    },
};
