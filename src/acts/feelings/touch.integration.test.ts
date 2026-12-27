import Clutter from 'gi://Clutter';

import {check, sleep, until} from '../../testing/checks.js';
import type {World} from '../../testing/world.js';
import {middleOf} from '../../testing/world.js';

export default async function (world: World): Promise<void> {
    const {mouse} = world;
    let mochi = await world.reset();
    await mouse.tap(mochi);
    check('a tap gives hearts', mochi.move === 'hop' && mochi.particles.length > 0, mochi.move);

    mochi = await world.reset('sit');
    const [x, y] = middleOf(mochi);
    for (let i = 0; i < 30; i++) {
        mouse.move(x + (i % 2 ? 20 : -20), y);
        await sleep(0.03);
    }
    check('rubbing pets', await until(() => mochi.move === 'pet', 1), mochi.move);

    mochi = await world.reset();
    mouse.move(...middleOf(mochi));
    await sleep(0.15);
    mouse.press(3);
    await sleep(0.1);
    mouse.release(3);
    await sleep(0.2);
    check('right click does a trick', mochi.move !== 'idle', mochi.move);

    mochi = await world.reset();
    const [gx, gy] = await mouse.grab(mochi);
    for (let i = 1; i <= 20; i++) {
        mouse.move(gx, gy - i * 8);
        await sleep(0.035);
    }
    await sleep(0.4);
    check('dragging lifts', mochi.held && mochi.h > 120, Math.round(mochi.h));
    mouse.release();
    await sleep(0.2);
    check('letting go drops gently', await until(() => !mochi.air && mochi.h === 0, 4) && !mochi.angry);

    mochi = await world.reset();
    const picked = (px: number, py: number) => global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, px, py);
    await sleep(0.2);
    const [bx, by] = middleOf(mochi);
    check('the body takes clicks', picked(bx, by) === mochi.hit);
    check('the space beside it does not', ![mochi.hit, mochi.canvas].some(actor => actor === picked(bx + 75, by)));
}
