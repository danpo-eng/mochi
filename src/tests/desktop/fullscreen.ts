import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, sleep, until} from '../support/checks.js';
import type {World} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const {mochi} = world;
    const window = world.openWindow('fullscreen');
    const covered = await until(() => Main.layoutManager.primaryMonitor?.inFullscreen, 15);
    check('a full-screen window opens', covered);
    await sleep(1.5);
    const {clock} = world.extension;
    await sleep(3);
    check('hides and pauses under full screen', !mochi.canvas.visible && world.extension.clock === clock);
    window.force_exit();
    check('returns after full screen', await until(() => mochi.canvas.visible && world.extension.clock > clock, 6));
}
