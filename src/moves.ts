import {FUN, GOLD, PINK, RED} from './draw.js';
import {P, match} from 'ts-pattern';

import type {Character} from './character.js';
import {NAP_SECONDS, SULK_SECONDS} from './settings.js';
import type {MoveName, Pose, SpotTrick, TravelTrick, Trick} from './types.js';

const {sin, cos, abs, min, max, exp, PI} = Math;
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
export const between = (a: number, b: number): number => a + Math.random() * (b - a);
export const clamp = (v: number, lo: number, hi: number): number => max(lo, min(hi, v));
const ease = (k: number): number => {
    k = clamp(k, 0, 1);
    return k * k * (3 - 2 * k);
};
const NOTES = FUN.slice(0, 4);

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

const BED_HEIGHT = 12;
export const ROCKET_SEAT = 46; // how high Mochi sits in the rocket

export function basePose(t: number): Pose {
    return {
        x: 0, y: 0, rot: 0, sx: 1, sy: 1 + sin(t * 2.6) * 0.018, grow: 1,
        aL: 0.12, aR: 0.12, reach: 1, step: null, stride: 0, dangle: 0, sit: false, kick: 0, hang: false,
        rocket: 0, aboard: false, flame: 0, lift: 0, tilt: 0,
        eyes: 'open', mouth: 'smile', blush: 0.75, lx: 0, ly: 0, blink: false,
        prop: null, dir: 1, rainbow: false, bed: 0, cover: 0, shadow: 1, t, at: 0, k: 0,
    };
}

function strut(p: Pose, s: number, b: {dir: number}): void {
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

function laugh(p: Pose, t: number): void {
    p.eyes = 'happy';
    p.mouth = 'open';
    p.y = abs(sin(t * 13)) * 5;
    p.rot = sin(t * 13) * 0.05;
    p.aL = p.aR = 0.4;
}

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

function floatAlong(p: Pose, t: number): void {
    p.aR = 0.98;
    p.dangle = 1;
    p.rot = sin(t * 1.8) * 0.1;
    p.mouth = 'open';
    p.prop = 'balloon';
}

function stretch(p: Pose, k: number): void {
    const e = sin(k * PI);
    p.sy = 1 + e * 0.13;
    p.sx = 1 - e * 0.06;
    p.aL = p.aR = 0.12 + e * 0.85;
    p.eyes = 'happy';
}

// Follows the shared clock, so everybody dances in step.
function groove(p: Pose): void {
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

function leaveBed(p: Pose, t: number): void {
    const k = clamp((t - 1.7) / 0.6, 0, 1);
    stretch(p, min(1, t / 1.6));
    p.y = BED_HEIGHT * (1 - k) + 4 * 20 * k * (1 - k);
}

// pose(p, t, k, b) shapes the body: t is seconds since the start, k runs from 0 to 1.
// start and tick get the character, for speech and particles.
// calm moves are redrawn less often, and quiet ones only when the pose visibly changes. Moves with motion 'travel' walk towards the character's goal.
interface Move {
    time: [shortest: number, longest: number]; // seconds
    pose(p: Pose, t: number, k: number, b: Character): void;
    start?(b: Character): void;
    tick?(b: Character, t: number, dt: number): void;
    next?: MoveName;
    calm?: true;
    quiet?: true;
    // How the body gets around while this move plays. Without one it stays in place.
    motion?: 'travel' | 'pester' | 'float' | 'rocket';
    // What happens at the end, before the next move.
    ending?: 'launch' | 'fall' | 'forgive' | 'cool down';
}

export const MOVES: Record<MoveName, Move> = {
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
    // By day Mochi takes short naps in the same bed.
    nap: {
        time: [4.4, 4.4], next: 'sleep',
        pose: goToBed,
    },
    sleep: {
        time: NAP_SECONDS, calm: true, next: 'getup',
        start(b) {
            b.say('zzz…', 4);
        },
        pose(p, t) {
            snooze(p, t);
            p.y = BED_HEIGHT;
        },
        tick: snore,
    },
    getup: {time: [2.6, 2.6], pose: leaveBed},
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
    stretch: {
        time: [1.6, 1.6],
        pose: (p, _t, k) => stretch(p, k),
    },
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
    build: {
        time: [3.8, 3.8], ending: 'launch',
        start(b) {
            b.say(pick(['Rocket time!', 'I built this myself!', 'To the moon!']), 2);
        },
        pose(p, t) {
            const hop = clamp((t - 2.1) / 0.6, 0, 1);
            p.rocket = clamp((t - 0.4) / 1.5, 0, 1);
            p.x = -50 * ease(t / 0.4) * (1 - ease(hop));
            p.lift = ROCKET_SEAT * hop + 4 * 26 * hop * (1 - hop);
            p.aboard = hop > 0.6;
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
            p.lift = ROCKET_SEAT;
            p.aL = p.aR = 0.8 + sin(t * 9) * 0.12;
            p.eyes = t % 3 > 1.8 ? 'happy' : 'open';
            p.mouth = 'open';
        },
        tick(b) {
            if (b.every(0.09))
                b.puff('steam', between(-8, 8), 0, between(-14, 14), 30, {s: 6, life: 0.7});
        },
    },
    float: {
        time: [60, 60], motion: 'float',
        pose: floatAlong,
    },
    pester: {
        time: [11, 14], motion: 'pester',
        pose(p, t) {
            floatAlong(p, t);
            p.y = sin(t * 3) * 5;
            p.mouth = t % 1.2 < 0.6 ? 'open' : 'smile';
            p.aL = 0.5 + sin(t * 14) * 0.25;
        },
    },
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
    roast: {
        time: [120, 120], calm: true,
        pose(p, t, k, b) {
            p.sit = true;
            p.dir = b.dir;
            p.lx = b.dir;
            p.ly = 0.4;
            p[b.dir < 0 ? 'aL' : 'aR'] = 0.42 + sin(t * 1.4) * 0.04;
            p.kick = sin(t * 2) * 1.2;
            p.eyes = t % 7 > 5.2 ? 'happy' : 'open';
            p.prop = 'roast';
        },
    },
    campsit: {
        time: [120, 120], calm: true,
        pose(p, t, k, b) {
            p.sit = true;
            p.lx = b.dir;
            p.kick = sin(t * 2.4) * 1.5;
            p.rot = sin(t * 1.5) * 0.04;
            p.eyes = t % 6 > 4.2 ? 'happy' : 'open';
            p.mouth = t % 6 > 4.2 ? 'open' : 'smile';
        },
    },
    campsleep: {
        time: [120, 120], calm: true,
        pose: snooze,
        tick: snore,
    },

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

const SPOT_TRICKS: SpotTrick[] = [
    'dance', 'hug', 'kind', 'joke', 'sneeze', 'trip', 'juggle', 'flip', 'party', 'balloon', 'bubbles', 'rainbow',
];
// These three need to get somewhere first, see character.ts.
const TRAVEL_TRICKS: TravelTrick[] = ['hang', 'peek', 'skate'];
export const TRICKS: Trick[] = [...SPOT_TRICKS, ...TRAVEL_TRICKS];
export const isTrick = (name: string): name is Trick => TRICKS.some(trick => trick === name);
export const isTravelTrick = (name: Trick): name is TravelTrick => TRAVEL_TRICKS.some(trick => trick === name);
