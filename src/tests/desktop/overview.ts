import Clutter from 'gi://Clutter';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, screenshot, sleep, until} from '../support/checks.js';
import type {World} from '../support/world.js';
import {middleOf} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const mochi = await world.reset('sit');
    const spot = middleOf(mochi);
    Main.overview.show();
    await until(() => Main.overview.visible && !Main.overview.animationInProgress, 5);
    await sleep(0.7);
    const picked = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, ...spot);
    check('never covers the dock in the overview', picked !== mochi.hit);
    const {clock} = world.extension;
    await sleep(1.5);
    check('pauses in the overview', world.extension.clock === clock);
    await screenshot('overview', 0, 0, global.stage.width, global.stage.height);
    await world.closeOverview();
    check('goes on after the overview', await until(() => world.extension.clock > clock, 2));
    await world.mouse.tap(mochi);
    check('can be tapped after the overview', mochi.move === 'hop', mochi.move);
}
