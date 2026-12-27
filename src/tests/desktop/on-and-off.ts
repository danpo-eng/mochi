import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, sleep, until} from '../support/checks.js';
import type {World} from '../support/world.js';
import {UUID} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const actors = () => Main.layoutManager.uiGroup.get_n_children();
    Main.extensionManager.disableExtension(UUID);
    await sleep(0.5);
    const without = actors();
    const off = () => !world.extension?.mochi && !world.extension?._timer && actors() === without;
    Main.extensionManager.enableExtension(UUID);
    await sleep(0.5);
    for (const [name, start, seconds] of [
        ['a visit', () => world.extension.start('visit'), 6],
        ['a drag', async () => {
            const [x, y] = await world.mouse.grab(world.mochi);
            world.mouse.move(x + 40, y - 150);
        }, 0.3],
    ] as [string, () => unknown, number][]) {
        await world.reset();
        await start();
        await sleep(seconds);
        Main.extensionManager.disableExtension(UUID);
        await sleep(0.5);
        world.mouse.release();
        check(`disabling during ${name} cleans up`, off(), `${without} then ${actors()}`);
        Main.extensionManager.enableExtension(UUID);
        check(`enabling after ${name} works`, await until(() => world.extension?.mochi, 3));
    }

    const cli = (verb: string) => Gio.Subprocess.new(['gnome-extensions', verb, UUID], Gio.SubprocessFlags.NONE);
    cli('disable');
    check('can be turned off from a terminal', await until(() => !world.extension?.mochi, 10));
    cli('enable');
    check('can be turned on from a terminal', await until(() => world.extension?.mochi, 10));

    // The screen lock switches the session mode, which unloads and reloads extensions.
    Main.sessionMode.pushMode('unlock-dialog');
    await sleep(1);
    check('is gone while the screen is locked', !world.extension?.mochi);
    Main.sessionMode.popMode('unlock-dialog');
    check('is back after unlocking', await until(() => world.extension?.mochi, 5));
}
