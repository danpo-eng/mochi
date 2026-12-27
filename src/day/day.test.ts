import GLib from 'gi://GLib';

import type {EventName, MoveName} from '../core/types.js';
import {check, log, sleep} from '../testing/checks.js';
import type {World} from '../testing/world.js';

// Plays eight hours in fast forward and looks at how much attention Mochi asks for.
export default async function (world: World): Promise<void> {
    const {extension: e, mochi} = world;
    const hours = 8, step = 0.1;
    GLib.source_remove(e._timer ?? 0);
    e._timer = null;
    const time: Partial<Record<MoveName, number>> = {}, events = {visit: 0, pester: 0};
    let talking = 0, bubbles = 0, wasTalking = false, angry = 0, showing = 0;
    const start = e.start.bind(e);
    e.start = (name: EventName) => {
        events[name]++;
        start(name);
    };
    for (let i = 0; i < hours * 3600 / step; i++) {
        e._last = GLib.get_monotonic_time() - step * 1e6;
        e._tick();
        time[mochi.move] = (time[mochi.move] ?? 0) + step;
        const talks = mochi.bubble.visible;
        talking += talks ? step : 0;
        bubbles += talks && !wasTalking ? 1 : 0;
        wasTalking = talks;
        angry += mochi.angry ? step : 0;
        showing += e.show ? step : 0;
        if (i % 2000 === 0)
            await sleep(0.01);
    }
    Reflect.deleteProperty(e, 'start');
    e._last = GLib.get_monotonic_time();
    e._schedule(33);
    const total = hours * 3600;
    const share = (seconds: number) => `${(seconds / total * 100).toFixed(1)}%`;
    for (const [move, seconds] of (Object.entries(time) as [string, number][]).sort((a, b) => b[1] - a[1]).slice(0, 12))
        log(`  ${share(seconds)} ${move}`);
    log(`  per hour: ${Object.entries(events).map(([k, n]) => `${(n / hours).toFixed(1)} ${k}`).join(', ')}, ${(bubbles / hours).toFixed(0)} bubbles`);
    const calm = (['sit', 'idle', 'ball', 'carve'] as MoveName[]).reduce((sum, k) => sum + (time[k] ?? 0), 0);
    check('is calm for more than half of the day', calm / total > 0.5, share(calm));
    check('but also moves around a lot', calm / total < 0.88, share(calm));
    check('talks little', talking / total < 0.1, share(talking));
    check('pesters at most three times an hour', events.pester / hours <= 3, events.pester);
    check('friends stay occasional', showing / total < 0.15, share(showing));
    check('friends come at least once an hour', events.visit / hours >= 1, events.visit);
    check('never sleeps during the day', !time.night && !time.bedtime);
    check('is never angry without a reason', angry === 0);
}
