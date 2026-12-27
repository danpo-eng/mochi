// What Mochi does alone while sitting: playing with a ball, and carving little figures out of wood.
import {P, match} from 'ts-pattern';

import {ease, pick} from './math.js';
import type {Figure, Move, Pastime, Pose} from './types.js';

const {sin, abs, min, PI} = Math;

const THROW_SECONDS = 0.9;
const CARVE_SECONDS = 16, SHOW_SECONDS = 6;
const CHIP = '#f2d3a0';
const FIGURES: Record<Figure, string> = {
    heart: 'I made you a heart!',
    star: 'Look! A star, for you!',
    cat: 'It\'s a cat! …I think.',
    mochi: 'It\'s me! But wooden!',
};

// Where the ball is between two hands: side runs from -1 (left) to 1 (right), up from 0 to 1.
export function ballAt(t: number): {side: number, up: number} {
    const n = Math.floor(t / THROW_SECONDS), k = t / THROW_SECONDS - n;
    const direction = n % 2 ? -1 : 1;
    return {side: direction * (2 * k - 1), up: 4 * k * (1 - k)};
}

function carve(p: Pose, t: number): void {
    p.made = min(1, t / CARVE_SECONDS);
    // The arms tuck in, because the paws are busy in the lap.
    p.aL = p.aR = 0;
    p.reach = 0.3;
    p.lx = 0;
    p.ly = 0.9;
    p.rot = sin(t * 1.1) * 0.03;
    // Sticks to it, with a pause now and then to look at it from the side.
    p.mouth = t % 5 > 4 ? 'o' : 'smile';
    p.rot += ease(t % 5 - 4) * 0.1;
}

function show(p: Pose, t: number): void {
    p.made = 1;
    p.aL = 0.3;
    p.aR = 0.55 + ease(t * 2) * 0.4;
    p.rot = sin(t * 3) * 0.05;
    p.kick = sin(t * 6) * 2;
    p.eyes = t > 0.5 ? 'happy' : 'star';
    p.mouth = 'open';
    p.blush = 1;
}

export const PASTIMES: Record<Pastime, Move> = {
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
    carve: {
        time: [CARVE_SECONDS + SHOW_SECONDS, CARVE_SECONDS + SHOW_SECONDS], calm: true,
        start(b) {
            b.figure = pick(Object.keys(FIGURES) as Figure[]);
        },
        pose(p, t, _k, b) {
            p.sit = true;
            p.prop = 'carving';
            p.figure = b.figure;
            match(t)
                .with(P.number.lt(CARVE_SECONDS), () => carve(p, t))
                .otherwise(() => show(p, t - CARVE_SECONDS));
        },
        tick(b, t) {
            if (t < CARVE_SECONDS && b.every(0.45))
                b.puff('dot', 8, -26, 20 + abs(sin(t * 7)) * 30, -35, {c: CHIP, g: 190, s: 2, life: 0.8});
            if (t > CARVE_SECONDS + 0.4)
                b.once(() => b.say(FIGURES[b.figure], 4));
        },
    },
};
