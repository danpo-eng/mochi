import {expect, test} from 'vitest';

import {clamp, ease, pick, weighted} from './math.js';

test('clamp keeps a number between two others', () => {
    expect([-5, 0.5, 5].map(v => clamp(v, 0, 1))).toEqual([0, 0.5, 1]);
});

test('ease starts at 0, ends at 1 and never goes back', () => {
    const steps = Array.from({length: 21}, (_, i) => ease(i / 20));
    expect([ease(-1), steps[0], steps[20], ease(2)]).toEqual([0, 0, 1, 1]);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
});

test('pick only returns what is in the list', () => {
    const list = ['a', 'b', 'c'];
    expect(Array.from({length: 100}, () => pick(list)).every(v => list.includes(v))).toBe(true);
});

test('weighted follows the weights, and never picks a weight of 0', () => {
    const counts = {often: 0, rarely: 0, never: 0};
    for (let i = 0; i < 10000; i++)
        counts[weighted({often: 9, rarely: 1, never: 0})]++;
    expect(counts.never).toBe(0);
    expect(counts.often / 10000).toBeCloseTo(0.9, 1);
});
