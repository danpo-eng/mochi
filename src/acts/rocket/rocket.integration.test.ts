import {check, screenshot, until} from '../../testing/checks.js';
import type {World} from '../../testing/world.js';

export default async function (world: World): Promise<void> {
    const mochi = await world.reset();
    mochi.flyAround();
    check('takes off', await until(() => mochi.move === 'rocket' && mochi.h > 100, 8), mochi.move);
    check('a tiny Mochi is behind the window', mochi.pose.aboard && mochi.pose.grow < 0.6, mochi.pose.grow);
    const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
    await screenshot('rocket', x, y, mochi.canvas.width, mochi.canvas.height);
    check('the rocket pops and Mochi falls', await until(() => mochi.air, 20), mochi.move);
    check('lands with a splat, as big as before', await until(() => mochi.move === 'splat' && mochi.pose.grow === 1, 5), mochi.move);
}
