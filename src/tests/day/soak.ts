import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, log, memoryMB, until} from '../support/checks.js';
import type {World} from '../support/world.js';
import {UUID} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const minutes = Number(GLib.getenv('MOCHI_TEST_SOAK') ?? 20);
    const end = GLib.get_monotonic_time() + minutes * 60e6;
    const samples: number[] = [];
    while (GLib.get_monotonic_time() < end) {
        await world.reset();
        world.extension.start('visit');
        await until(() => !world.extension.show, 200);
        for (let i = 0; i < 10; i++) {
            Main.extensionManager.disableExtension(UUID);
            await until(() => !world.extension?.mochi, 5);
            Main.extensionManager.enableExtension(UUID);
            await until(() => world.extension?.mochi, 5);
        }
        samples.push(await memoryMB());
        log(`memory ${samples[samples.length - 1].toFixed(1)} MB`);
    }
    // The first round still fills caches.
    const growth = samples[samples.length - 1] - samples[1];
    check(`memory stays flat over ${minutes} minutes`, growth < 10, `${growth.toFixed(1)} MB`);
}
