import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {check, until} from '../testing/checks.js';
import type {World} from '../testing/world.js';

export default async function (world: World): Promise<void> {
    const mochi = (command: string) => Gio.Subprocess.new(
        [`${GLib.get_home_dir()}/.local/bin/mochi`, command], Gio.SubprocessFlags.NONE);
    mochi('stop');
    check('mochi stop hides Mochi', await until(() => !world.extension?.mochi, 10));
    mochi('start');
    check('mochi start brings Mochi back', await until(() => world.extension?.mochi, 10));
    mochi('uninstall');
    check('leaves the running desktop when uninstalled', await until(() => !world.extension?.mochi, 10));
}
