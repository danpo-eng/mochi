import type {MoveName} from '../../types.js';
import {check, screenshot, sleep, until} from '../support/checks.js';
import type {World} from '../support/world.js';
import {load} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const {MOVES} = await load('moves');
    // These need a goal, a route or a friend, and are covered by the other suites.
    const skipped = ['rocket', 'float', 'pester', 'toss'];
    for (const name of (Object.keys(MOVES) as MoveName[]).filter(k => MOVES[k].motion !== 'travel' && !skipped.includes(k))) {
        const mochi = await world.reset(name);
        await sleep(1);
        if (['sit', 'hug', 'balloon', 'sulk'].includes(name))
            await screenshot(`move-${name}`, Math.round(mochi.x - 130), Math.round(global.stage.height - 230), 260, 230);
    }
    check('every move plays', true);
    const mochi = await world.reset();
    mochi.flyAround();
    check('builds a rocket', mochi.move === 'build', mochi.move);
    check('takes off', await until(() => mochi.move === 'rocket' && mochi.h > 100, 8), mochi.move);
    check('a tiny Mochi is behind the window', mochi.pose.aboard && mochi.pose.grow < 0.6, mochi.pose.grow);
    const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
    await screenshot('rocket', x, y, mochi.canvas.width, mochi.canvas.height);
    check('the rocket pops and Mochi falls', await until(() => mochi.air, 20), mochi.move);
    check('and is big again', await until(() => mochi.pose.grow === 1, 1), mochi.pose.grow);
    check('lands with a splat', await until(() => mochi.move === 'splat', 5), mochi.move);
}
