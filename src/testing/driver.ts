// Runs integration tests inside a hidden GNOME. A test is a file next to what it tests: acts/sleep/sleep.
import GLib from 'gi://GLib';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {check, log, sleep, until} from './checks.js';
import {UUID, World} from './world.js';

const TESTS = (GLib.getenv('MOCHI_TEST_SUITES') ?? '').split(',');
// These look at a moment that is over once the other tests can start.
const FIRST = 'install/first-login', GONE = 'install/gone';

type Test = (world: World) => Promise<void>;

declare global {
    var mochiTestStarted: boolean | undefined;
}

export default class MochiTest extends Extension {
    override enable(): void {
        // Unlocking enables every extension again, but the tests run once.
        if (globalThis.mochiTestStarted)
            return;
        globalThis.mochiTestStarted = true;
        this._run().catch(error => log(`FAIL test crashed (${error}\n${error.stack})`)).finally(() => log('DONE'));
    }

    override disable(): void {}

    async _run(): Promise<void> {
        await until(() => !Main.layoutManager._startingUp, 30);
        if (TESTS.includes(GONE)) {
            await sleep(3);
            check('Mochi stays away after uninstalling', !Main.extensionManager.lookup(UUID));
            return;
        }
        const world = new World(this.path);
        await until(() => world.extension?.mochi, 10);
        if (TESTS.includes(FIRST))
            await this._test(FIRST, world);
        await world.closeOverview();

        const loaded = Main.extensionManager.lookup(UUID);
        check('Mochi loads', world.extension?.mochi && !loaded?.error, loaded?.error ?? '');
        if (!world.extension?.mochi)
            return;
        world.mouse.move(...world.corner());
        for (const name of TESTS.filter(test => test !== FIRST)) {
            await this._test(name, world);
            if (world.extension?.mochi)
                await world.reset();
        }
    }

    async _test(name: string, world: World): Promise<void> {
        log(`# ${name}`);
        const test = await import(`../${name}.integration.test.js`) as {default: Test};
        await test.default(world);
    }
}
