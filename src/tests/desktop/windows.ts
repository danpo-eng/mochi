import Clutter from 'gi://Clutter';

import {check, sleep, until} from '../support/checks.js';
import type {World} from '../support/world.js';
import {middleOf, workArea} from '../support/world.js';

// Mochi should not disturb work in a window behind it.
export default async function (world: World): Promise<void> {
    const {mouse} = world;
    const mochi = await world.reset();
    const app = world.openWindow();
    const opened = () => global.get_window_actors().map(a => a.meta_window).find(w => w?.get_wm_class() !== null);
    const ready = await until(opened, 20);
    await sleep(1);
    const window = opened();
    check('a window opens and stays', ready && window);
    if (!ready || !window) {
        app.force_exit();
        return;
    }
    window.activate(global.get_current_time());
    await until(() => global.display.focus_window === window, 5);
    const floor = () => workArea().y + workArea().height;
    const middle = workArea().x + workArea().width / 2;

    window.move_frame(true, Math.round(middle - 350), floor() - window.get_frame_rect().height);
    await sleep(0.5);
    await mouse.tap(mochi);
    check('tapping keeps the keyboard in the window', global.display.focus_window === window && mochi.move === 'hop');
    await world.reset();
    const [x, y] = middleOf(mochi);
    const beside = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x + 75, y);
    check('clicks beside Mochi reach the window', (window.get_compositor_private() as unknown as Clutter.Actor).contains(beside), beside);

    window.move_frame(true, Math.round(middle - 350), workArea().y + 20);
    await sleep(0.5);
    await world.reset('sit');
    const before = window.get_frame_rect();
    const [fromX, fromY] = [before.x + 200, before.y + 20];
    mouse.move(fromX, fromY);
    await sleep(0.2);
    mouse.press();
    for (let i = 1; i <= 40; i++) {
        mouse.move(fromX + (x - fromX) * i / 40, fromY + (y - fromY) * i / 40);
        await sleep(0.03);
    }
    for (let i = 0; i < 30; i++) {
        mouse.move(x + (i % 2 ? 20 : -20), y);
        await sleep(0.03);
    }
    const during = mochi.move;
    mouse.release();
    await sleep(0.3);
    const after = window.get_frame_rect();
    check('a window can be dragged over Mochi', after.y - before.y > 200 && during === 'sit', `${after.y - before.y} px, ${during}`);
    app.force_exit();
    await until(() => !opened(), 5);
}
