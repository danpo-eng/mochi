import {expect, test} from 'vitest';

import {isDuring, parseNight} from './night.js';

const at = (hour: number, minute = 0) => new Date(2026, 5, 1, hour, minute);

test('reads two times', () => {
    expect(parseNight('22:30 7:00')).toEqual({from: 22 * 60 + 30, to: 7 * 60});
});

test.each(['off', '', '22:00', 'late early'])('"%s" means no bedtime', text => {
    expect(isDuring(parseNight(text), at(23))).toBe(false);
});

test.each([
    ['22:00 7:00', at(21, 59), false],
    ['22:00 7:00', at(22), true],
    ['22:00 7:00', at(0), true],
    ['22:00 7:00', at(6, 59), true],
    ['22:00 7:00', at(7), false],
    ['1:00 9:00', at(0, 59), false],
    ['1:00 9:00', at(5), true],
    ['1:00 9:00', at(9), false],
])('%s at %s: %s', (times, now, asleep) => {
    expect(isDuring(parseNight(times), now)).toBe(asleep);
});
