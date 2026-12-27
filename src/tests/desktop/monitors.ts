import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, sleep, until} from '../support/checks.js';
import type {Placement, Screen} from '../support/screens.js';
import {configure, works} from '../support/screens.js';
import type {World} from '../support/world.js';
import {insidePrimary, workArea} from '../support/world.js';

export default async function (world: World): Promise<void> {
    check('there are two monitors', Main.layoutManager.monitors.length === 2);
    await works(world, 'with two monitors');
    const {left, right} = {left: workArea().x, right: workArea().x + workArea().width};
    const mochi = await world.reset();
    await world.mouse.throw(mochi, 350, -100);
    await until(() => !mochi.air, 8);
    check('a throw stays on its monitor', mochi.x >= left && mochi.x <= right, Math.round(mochi.x));

    const both = (second: boolean) => ([a, b]: Screen[]): Placement[] => [
        {x: 0, scale: 1, primary: !second, screen: a}, {x: a.width, scale: 1, primary: second, screen: b},
    ];
    await configure(both(true));
    check('follows the primary monitor', await until(() => insidePrimary(world.mochi), 3));
    await works(world, 'after the primary monitor moved');
    world.extension.start('visit');
    await sleep(5);
    await configure(([a]) => [{x: 0, scale: 1, primary: true, screen: a}]);
    check('survives unplugging during a visit', await until(() => insidePrimary(world.mochi), 3));
    check('the visit still ends', await until(() => !world.extension.show, 150));
    await configure(both(false));
    await works(world, 'after plugging back in');
}
