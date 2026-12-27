import {check, sleep, until} from '../support/checks.js';
import type {World} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const mochi = await world.reset();
    world.extension.trick('hang');
    check('reaches the top and hangs', await until(() => mochi.move === 'hang', 20), mochi.move);
    await sleep(1);
    await world.mouse.tap(mochi);
    check('a tap makes it fall', mochi.air);
    check('goes splat', await until(() => mochi.move === 'splat', 5), mochi.move);
    check('gets up again', await until(() => mochi.move !== 'splat', 5));
}
