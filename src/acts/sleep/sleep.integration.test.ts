import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {check, screenshot, sleep, until} from '../../testing/checks.js';
import type {World} from '../../testing/world.js';

export default async function (world: World): Promise<void> {
    const {extension: e, mochi} = world;
    const command = (...words: string[]) => Gio.Subprocess.new(
        [`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`, ...words], Gio.SubprocessFlags.NONE);
    const hour = (add: number) => `${(new Date().getHours() + add + 24) % 24}:00`;
    command('sleep', hour(-1), hour(2));
    check('mochi sleep is picked up', await until(() => e.config.isNight, 5));
    const picture = (name: string) => {
        const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
        return screenshot(name, x - 20, y, mochi.canvas.width + 40, mochi.canvas.height);
    };
    mochi.length = 0;
    await until(() => mochi.move === 'bedtime' && mochi.t > 0.45, 3);
    await picture('night-1-bed');
    await until(() => mochi.t > 2.8, 3);
    await picture('night-2-yawn');
    check('goes to bed at night', await until(() => mochi.move === 'night', 6), mochi.move);
    await sleep(3);
    check('has a bed and a blanket', mochi.pose.bed === 1 && mochi.pose.cover === 1);
    await picture('night-3-asleep');
    e._mumbleAt = 0;
    check('mumbles while asleep', await until(() => mochi.bubble.visible && mochi.bubble.text.includes('…'), 2), mochi.bubble.text);
    await picture('night-4-mumble');
    await world.mouse.tap(mochi);
    check('a tap only makes Mochi mumble', mochi.move === 'night' && mochi.bubble.visible, mochi.move);
    await world.mouse.throw(mochi, 60, -60);
    check('can be carried while asleep', await until(() => mochi.move === 'bedtime', 4), mochi.move);
    check('and goes back to sleep there', await until(() => mochi.move === 'night', 6), mochi.move);
    await sleep(0.5);
    for (let i = 0; i < 4; i++)
        await world.mouse.tap(mochi);
    check('no number of taps wakes Mochi', mochi.move === 'night', mochi.move);
    command('play', 'hug');
    check('mochi play wakes Mochi', await until(() => mochi.move === 'hug', 5), mochi.move);
    check('and the bed goes away', await until(() => mochi.pose.bed === 0, 2));
    world.mouse.move(...world.corner());
    check('then goes straight back to bed', await until(() => mochi.move === 'night', 12), mochi.move);
    await world.reset('sit');
    await world.mouse.throw(mochi, 60, -60);
    world.mouse.move(...world.corner());
    check('picking up an awake Mochi at bedtime does not keep Mochi up', await until(() => mochi.move === 'night', 10), mochi.move);
    command('sleep', hour(3), hour(4));
    check('wakes up in the morning', await until(() => mochi.move === 'morning', 5), mochi.move);
    await sleep(0.8);
    await picture('night-5-morning');
    command('sleep', 'off');
    check('mochi sleep off means no bedtime', await until(() => e.config.night === null, 5));
}
