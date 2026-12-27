import {expect, test} from 'vitest';

import type {BatteryState} from './battery.js';
import {batteryEvent} from './battery.js';

const CHARGING = 1, DISCHARGING = 2;
const battery = (state: number, percent: number, present = true): BatteryState => ({state, percent, present});

test.each([
    ['notices the charger', battery(DISCHARGING, 50), battery(CHARGING, 50), 'plugged'],
    ['notices a low battery', battery(DISCHARGING, 16), battery(DISCHARGING, 15), 'low'],
    ['says so only once', battery(DISCHARGING, 15), battery(DISCHARGING, 14), null],
    ['ignores a computer without one', battery(DISCHARGING, 16, false), battery(DISCHARGING, 5, false), null],
])('%s', (_name, before, now, event) => {
    expect(batteryEvent(before, now)).toBe(event);
});
