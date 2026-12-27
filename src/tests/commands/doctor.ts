import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, until} from '../support/checks.js';
import type {World} from '../support/world.js';
import {UUID} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const ask = () => new Promise<{text: string, status: number}>(done => {
        const doctor = Gio.Subprocess.new([`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`, 'doctor'],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_MERGE);
        doctor.communicate_utf8_async(null, null, (_, result) => {
            const [, text] = doctor.communicate_utf8_finish(result);
            done({text, status: doctor.get_exit_status()});
        });
    });
    let {text, status} = await ask();
    check('mochi doctor finds a healthy Mochi', status === 0 && text.includes('✓ Mochi is running'), text);
    Main.extensionManager.disableExtension(UUID);
    await until(() => !world.extension.mochi, 5);
    ({text, status} = await ask());
    check('mochi doctor notices a hidden Mochi', status === 1 && text.includes('Fix: mochi start'), text);
    Main.extensionManager.enableExtension(UUID);
    check('and Mochi comes back', await until(() => world.extension.mochi, 5));
}
