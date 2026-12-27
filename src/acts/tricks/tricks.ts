import {P, match} from 'ts-pattern';

import {between, ease, pick} from '../../core/math.js';
import type {Move} from '../../core/types.js';
import {FUN, GOLD, PINK, RED} from '../../drawing/canvas.js';
import {NOTES, groove, laugh} from '../friends/together.js';
import {strut} from '../walk/walk.js';

const {sin, cos, abs, min, max, exp, PI} = Math;

const KIND = [
    'You make this desk a nicer place.',
    'Small steps still count.',
    'You are doing better than you think.',
    'I am so glad you are here.',
    'Be gentle with yourself today, ok?',
];

const JOKES = [
    ['What do you call a fake noodle?', 'An impasta!'],
    ['What do you call a bear with no teeth?', 'A gummy bear!'],
    ['Why did the scarecrow win a prize?', 'He was outstanding in his field!'],
    ['What do you call a sleeping dinosaur?', 'A dino-snore!'],
];

export const TRICK_MOVES: Record<'dance' | 'hug' | 'kind' | 'joke' | 'sneeze' | 'trip' | 'juggle' | 'flip' | 'party' | 'balloon' | 'bubbles' | 'rainbow', Move> = {
    dance: {
        time: [5.2, 5.2],
        start(b) {
            b.say(pick(['This is my song!', 'Dance with me!']), 2);
        },
        pose(p) {
            groove(p);
            p.x = sin(p.t * 6.2) * 9;
        },
        tick(b) {
            if (b.every(0.36))
                b.puff('note', between(-55, 55), -95, between(-8, 8), -30, {c: pick(NOTES)});
        },
    },
    hug: {
        time: [3.6, 3.6],
        start(b) {
            b.say(pick(['Biiig hug!', 'Come here, you.', 'Hug delivered.']), 3);
        },
        pose(p, t, k) {
            const e = ease(k * 4) * ease((1 - k) * 4);
            p.grow = 1 + e * 0.35;
            p.reach = 1 + e * 0.35;
            p.aL = p.aR = 0.12 + e * 0.45 + sin(t * 5) * 0.05;
            p.rot = sin(t * 3) * 0.05;
            p.eyes = 'happy';
            p.mouth = 'open';
            p.blush = 1;
            p.prop = 'hug';
        },
        tick(b) {
            if (b.every(0.25))
                b.puff('heart', between(-70, 70), -60, between(-8, 8), -34, {c: pick([RED, PINK])});
        },
    },
    kind: {
        time: [4.4, 4.4],
        start(b) {
            b.say(pick(KIND), 4.2);
        },
        pose(p, t) {
            p.eyes = t % 2.2 > 1.5 ? 'happy' : 'open';
            p.aL = p.aR = 0.34 + sin(t * 3) * 0.05;
            p.rot = sin(t * 2) * 0.06;
            p.blush = 1;
        },
    },
    joke: {
        time: [6.4, 6.4],
        start(b) {
            b.joke = pick(JOKES);
            b.say(b.joke[0], 3.2);
        },
        pose(p, t) {
            match(t)
                .with(P.number.lt(3.2), () => {
                    p.aR = 0.55 + sin(t * 4) * 0.08;
                    p.lx = sin(t * 2);
                })
                .otherwise(() => {
                    laugh(p, t);
                });
        },
        tick(b, t) {
            if (t > 3.2)
                b.once(() => b.say(b.joke[1], 3));
        },
    },
    sneeze: {
        time: [4, 4],
        start(b) {
            b.say('Ah… ah…', 1.7);
        },
        pose(p, t) {
            match(t)
                .with(P.number.lt(1.8), () => {
                    p.eyes = 'shut';
                    p.mouth = 'o';
                    p.sy = 1 + ease(t / 1.8) * 0.16 + sin(t * 18) * 0.015;
                    p.rot = -ease(t / 1.8) * 0.12;
                })
                .otherwise(() => {
                    const f = t - 1.8;
                    p.eyes = f < 0.6 ? 'shut' : 'wide';
                    p.mouth = f < 0.6 ? 'open' : 'smile';
                    p.sy = 1 - exp(-f * 6) * cos(f * 16) * 0.34;
                    p.sx = 2 - p.sy;
                    p.y = f < 0.35 ? 4 * 20 * (f / 0.35) * (1 - f / 0.35) : 0;
                    p.blush = 1;
                });
        },
        tick(b, t, dt) {
            if (t < 1.8)
                return;
            b.x -= 330 * exp(-(t - 1.8) * 5) * dt;
            b.once(() => {
                b.say('CHOO! …excuse me.', 2);
                for (let i = 0; i < 14; i++)
                    b.puff(pick(['star', 'dot', 'steam']), 14, -36, between(40, 170), between(-50, 30), {c: pick(FUN), s: between(3, 6), life: 0.9, drag: 1.5});
            });
        },
    },
    trip: {
        time: [5.4, 5.4],
        pose(p, t) {
            match(t)
                .with(P.number.lt(1.6), () => {
                    strut(p, t * 13, {dir: 1});
                    p.eyes = 'happy';
                })
                .with(P.number.lt(3.6), () => {
                    const f = min(1, (t - 1.6) / 0.35);
                    p.rot = f * f * PI / 2 + exp(-max(0, t - 1.95) * 6) * sin(max(0, t - 1.95) * 26) * 0.14;
                    p.y = sin(f * PI) * 14;
                    p.eyes = f < 1 ? 'wide' : 'dizzy';
                    p.mouth = 'o';
                    p.aL = p.aR = 0.8;
                })
                .otherwise(() => {
                    p.rot = (1 - ease((t - 3.6) / 0.5)) * PI / 2;
                    p.blush = 1;
                    p.eyes = t > 4.2 ? 'happy' : 'open';
                    p.aL = p.aR = 0.35;
                    p.lx = -0.8;
                });
        },
        tick(b, t, dt) {
            if (t < 1.9)
                b.x += 55 * dt;
            if (t > 4.1)
                b.once(() => b.say(pick(['I meant to do that.', 'Nobody saw that, right?', 'Just checking the floor!']), 2.4));
        },
    },
    juggle: {
        time: [5.4, 5.4],
        start(b) {
            b.say('Watch this!', 1.6);
        },
        pose(p, t) {
            const s = t / 0.55;
            p.aL = 0.42 + sin(s * PI) * 0.1;
            p.aR = 0.42 - sin(s * PI) * 0.1;
            p.mouth = 'o';
            p.ly = -0.9;
            p.lx = sin(s * 2) * 0.7;
            p.sy = 1 + sin(s * PI * 2) * 0.03;
            p.prop = 'juggle';
        },
    },
    flip: {
        time: [2, 2],
        pose(p, t) {
            match(t)
                .with(P.number.lt(0.3), () => {
                    p.sy = 1 - ease(t / 0.3) * 0.28;
                    p.sx = 1 + ease(t / 0.3) * 0.16;
                })
                .with(P.number.lt(1.1), () => {
                    const f = (t - 0.3) / 0.8;
                    p.y = 4 * 88 * f * (1 - f);
                    p.rot = -ease(f) * PI * 2;
                    p.aL = p.aR = 0.9;
                    p.eyes = 'wide';
                    p.mouth = 'open';
                    p.dangle = 1;
                })
                .otherwise(() => {
                    const f = t - 1.1;
                    p.sy = 1 - exp(-f * 7) * cos(f * 20) * 0.26;
                    p.sx = 2 - p.sy;
                    p.aL = p.aR = 0.95;
                    p.eyes = 'star';
                    p.mouth = 'open';
                });
        },
        tick(b, t) {
            if (t > 1.1)
                b.once(() => {
                    b.say('Ta-da!', 1.5);
                    for (let i = 0; i < 9; i++)
                        b.puff('star', between(-45, 45), -15, between(-60, 60), between(-95, -35), {c: GOLD, g: 120, s: between(4, 7)});
                });
        },
    },
    party: {
        time: [3.2, 3.2],
        start(b) {
            b.say('Three, two, one…', 0.9);
        },
        pose(p, t) {
            p.aR = 0.72;
            p.prop = 'party';
            match(t)
                .with(P.number.lt(0.9), () => {
                    p.aL = 0.3;
                    p.rot = -0.05;
                })
                .otherwise(() => {
                    p.eyes = 'happy';
                    p.mouth = 'open';
                    p.aL = 0.8 + sin(t * 14) * 0.15;
                    p.y = abs(sin(t * 7)) * 14;
                });
        },
        tick(b, t) {
            if (t > 0.9)
                b.once(() => {
                    b.say(b.cheer ?? 'Hooray for you!', 2);
                    for (let i = 0; i < 60; i++)
                        b.puff('conf', 58, -72, between(-170, 45), between(-190, -30), {c: pick(FUN), g: 130, s: between(2.5, 4.5), life: between(1.5, 2.3), drag: 1.2});
                });
        },
    },
    balloon: {
        time: [7, 7],
        start(b) {
            b.say('Up, up and away!', 2);
        },
        pose(p, t, k) {
            p.y = sin(k * PI) ** 1.4 * 170;
            p.x = sin(t * 1.5) * 14 * sin(k * PI);
            p.rot = sin(t * 1.8) * 0.12;
            p.aR = 0.98;
            p.dangle = 1;
            p.eyes = t % 3 > 2 ? 'happy' : 'open';
            p.mouth = 'open';
            p.prop = 'balloon';
        },
    },
    bubbles: {
        time: [5, 5],
        pose(p, t) {
            p.aR = 0.58;
            p.mouth = 'o';
            p.lx = 0.9;
            p.ly = -0.2;
            p.sy = 1 + sin(t * 5) * 0.035;
            p.prop = 'bubbles';
        },
        tick(b) {
            if (b.every(0.28))
                b.puff('bubble', 64, -72, between(-14, 14), between(-34, -14), {s: between(4, 10), life: between(2, 3.5)});
        },
    },
    rainbow: {
        time: [5.4, 5.4],
        start(b) {
            b.say('I made you a rainbow!', 3);
        },
        pose(p, t) {
            p.aL = p.aR = ease(t * 1.6) * 0.92;
            p.eyes = t > 1.2 ? 'happy' : 'star';
            p.mouth = 'open';
            p.y = t > 1.2 ? abs(sin(t * 5)) * 6 : 0;
            p.rainbow = true;
        },
        tick(b, t) {
            if (t > 1.2 && b.every(0.2))
                b.puff('star', between(-100, 100), between(-120, -20), 0, -8, {c: '#ffffff', s: between(3, 6), life: 1});
        },
    },
};
