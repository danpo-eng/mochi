import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, until} from '../support/checks.js';
import type {World} from '../support/world.js';
import {UUID} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const folder = Object.getPrototypeOf(Gio.File.new_for_path('/'));
    const original = folder.monitor_directory;
    folder.monitor_directory = () => {
        throw new Error('no watchers left');
    };
    Main.extensionManager.disableExtension(UUID);
    await until(() => !world.extension.mochi, 5);
    Main.extensionManager.enableExtension(UUID);
    check('Mochi appears even without file watchers', await until(() => world.extension.mochi && world.extension.config, 5));
    if (original)
        folder.monitor_directory = original;
    Main.extensionManager.disableExtension(UUID);
    await until(() => !world.extension.mochi, 5);
    Main.extensionManager.enableExtension(UUID);
    check('and is normal again afterwards', await until(() => world.extension.config?._monitor, 5));
}
