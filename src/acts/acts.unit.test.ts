import type Cairo from 'cairo';
import {expect, test} from 'vitest';

import type {Character} from '../core/character.js';
import {basePose} from '../core/pose.js';
import type {DrawnParticle, Figure, MoveName, Who} from '../core/types.js';
import {drawCharacter} from '../drawing/draw.js';
import {MOVES, TRICKS} from './index.js';

const STEP = 0.05;
const LONGEST = 100; // seconds. Only the night lasts longer.
const NAMES = Object.keys(MOVES) as MoveName[];

// Stands in for GNOME's drawing, and refuses a number that is not one.
const paper = new Proxy({}, {
    get: (_target, method) => (...values: unknown[]) => {
        if (values.some(value => typeof value === 'number' && !Number.isFinite(value)))
            throw new Error(`${String(method)}(${values.join(', ')})`);
    },
}) as Cairo.Context;

// Only what a move uses. It says yes to every "every", so everything a move can do happens.
function actor(length: number, figure: Figure = 'cat'): Character {
    return {
        x: 500, dir: 1, speed: 45, length, figure, loved: true, cheer: null, joke: [],
        say() {}, puff() {}, every: () => true, once: (fn: () => void) => fn(),
    } as unknown as Character;
}

function play(name: MoveName, who: Who, figure?: Figure): void {
    const move = MOVES[name], length = Math.min(move.time[1], LONGEST), b = actor(length, figure);
    move.start?.(b);
    for (let t = 0; t <= length; t += STEP) {
        const p = basePose(t);
        p.at = t;
        p.k = t / length;
        move.pose(p, t, p.k, b);
        move.tick?.(b, t, STEP);
        drawCharacter(paper, 192, who, p, [] as DrawnParticle[]);
    }
}

// A new move is tested without writing anything here.
test.each(NAMES)('%s can be played and drawn from start to end', name => {
    expect(() => play(name, 'mochi')).not.toThrow();
});

test.each(['sunny', 'pinch', 'pixel'] as const)('%s can do everything Mochi does', friend => {
    expect(() => NAMES.forEach(name => play(name, friend))).not.toThrow();
});

test.each(['heart', 'star', 'cat', 'mochi'] as const)('a wooden %s can be carved', figure => {
    expect(() => play('carve', 'mochi', figure)).not.toThrow();
});

test('every trick is a move', () => {
    expect(TRICKS.filter(trick => !NAMES.includes(trick))).toEqual([]);
});
