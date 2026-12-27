import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type {BatteryState} from './battery.js';
import type {EventName} from '../core/types.js';
import {check, screenshot, sleep, until} from '../testing/checks.js';
import type {World} from '../testing/world.js';
import {load} from '../testing/world.js';

export default async function (world: World): Promise<void> {
    const {extension: e} = world;
    const says = (text: string) => until(() => world.mochi.bubble.visible && world.mochi.bubble.text.includes(text), 4);
    let mochi = await world.reset('idle');
    e._hint = 0;
    e._hintAt = 0;
    const {clock} = e;
    e.clock = 5;
    check('a new user is told to tap', await says('Tap me'), mochi.bubble.text);
    await world.mouse.tap(mochi);
    e._hintAt = 0;
    check('and then to throw', await says('throw me'), mochi.bubble.text);
    await world.mouse.throw(mochi, 60, -120);
    check('and then the lesson is over', await until(() => e._hint === 2, 3));
    e.clock = Math.max(clock, e.clock);
    world.mouse.move(...world.corner());

    mochi = await world.reset('sit');
    const {batteryEvent} = await load('day/battery');
    const at = (state: number, percent: number, present = true): BatteryState => ({state, percent, present});
    check('notices the charger', batteryEvent(at(2, 50), at(1, 50)) === 'plugged');
    check('notices a low battery once', batteryEvent(at(2, 16), at(2, 15)) === 'low' && !batteryEvent(at(2, 15), at(2, 14)));
    check('ignores a computer without a battery', !batteryEvent(at(2, 16, false), at(2, 5, false)));
    e._feel('low');
    check('asks for the charger', await says('plug us in'));
    mochi = await world.reset('sit');
    e._feel('plugged');
    check('enjoys the charger', mochi.move === 'pet', mochi.move);

    mochi = await world.reset('sit');
    e._year--;
    check('celebrates the new year', await until(() => mochi.move === 'party' && mochi.bubble.text.startsWith('Happy 2'), 4), mochi.bubble.text);
    await sleep(0.3);
    const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
    await screenshot('new-year', x - 20, y - 30, mochi.canvas.width + 40, mochi.canvas.height + 30);

    world.mochi.play('party');
    check('says it once', !mochi.cheer);
    const original = e.config.load;
    let loaded = 0;
    e.config.load = () => loaded++;
    e._day = 0;
    check('looks for a new outfit on a new day', await until(() => loaded === 1, 2));
    e.config.load = original;

    const met = Gio.File.new_for_path(`${GLib.get_user_config_dir()}/mochi/met`);
    if (met.query_exists(null))
        met.delete(null);
    met.make_directory(null); // Saving a file here now fails.
    let error = null;
    try {
        e.config.remember();
    } catch (e2) {
        error = e2;
    }
    check('keeps going when nothing can be saved', !error, error ?? '');
    met.delete(null);
    e.config.remember();

    mochi = await world.reset('sit');
    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
    settings.set_boolean('show-banners', false);
    await sleep(0.3);
    let started = 0;
    const start = e.start;
    e.start = () => started++;
    for (const name of Object.keys(e.due) as EventName[])
        e.due[name] = 0;
    const {TRICKS} = await load('acts/index');
    const loud = new Set<string>();
    const tricks: string[] = TRICKS;
    for (let i = 0; i < 100; i++) {
        e._choose();
        if (['build', 'rocket'].includes(mochi.move) || tricks.includes(mochi.move))
            loud.add(mochi.move);
    }
    check('Do Not Disturb keeps Mochi calm', loud.size === 0, [...loud]);
    check('Do Not Disturb keeps pestering and friends away', started === 0, started);
    settings.set_boolean('show-banners', true);
    await sleep(0.3);
    await world.reset('idle');
    e._choose();
    check('and they come back afterwards', started === 1, started);
    e.start = start;
    for (const name of Object.keys(e.due) as EventName[])
        e._plan(name);
}
