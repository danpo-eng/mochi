import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, screenshot, sleep, until} from '../testing/checks.js';
import type {World} from '../testing/world.js';
import {UUID} from '../testing/world.js';

// GNOME logs in to the overview. Mochi should wait there and greet when the desktop appears.
export default async function (world: World): Promise<void> {
    const {mochi} = world;
    check('Mochi is there after logging in', mochi, Main.extensionManager.lookup(UUID)?.error ?? '');
    if (!mochi)
        return;
    const inOverview = await until(() => Main.overview.visible && !Main.layoutManager._startingUp, 10);
    await sleep(5);
    Main.overview.hide();
    await until(() => !Main.overview.visible, 5);
    const {clock} = world.extension;
    await sleep(1);
    check('waits for the desktop to greet', inOverview && clock < 1 && mochi.bubble.visible && mochi.move === 'wave',
        `${mochi.move} after ${clock.toFixed(1)} s`);
    await screenshot('greeting', 0, 0, global.stage.width, global.stage.height);
    let busy = 0;
    for (let i = 0; i < 60; i++) {
        await sleep(0.5);
        busy += mochi.bubble.visible ? 0.5 : 0;
    }
    check('is mostly quiet in the first half minute', busy < 16, `spoke for ${busy} s`);
}
