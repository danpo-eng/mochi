import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import type {Character} from '../core/character.js';
import type MochiExtension from '../extension.js';
import type {MoveName} from '../core/types.js';
import {sleep, until} from './checks.js';
import {Mouse} from './mouse.js';

export const UUID = 'mochi@desktop-pet';

// The installed Mochi, not a second copy.
type Module<Name extends 'day/battery' | 'acts/index'> = {
    'day/battery': typeof import('../day/battery.js'),
    'acts/index': typeof import('../acts/index.js'),
}[Name];
export const load = <Name extends 'day/battery' | 'acts/index'>(name: Name): Promise<Module<Name>> =>
    import(`file://${Main.extensionManager.lookup(UUID)?.path}/${name}.js`);

export type Spot = [x: number, y: number];

export const workArea = () => Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
export function middleOf(who: Character): Spot {
    const [x, y] = who.hit.get_transformed_position();
    return [x + who.hit.width / 2, y + who.hit.height / 2];
}
export function insidePrimary(who: Character): boolean {
    const {x, y, width, height} = workArea();
    const [px, py] = middleOf(who);
    return px >= x && px < x + width && py >= y && py < y + height;
}

// The desktop a test plays on.
export class World {
    mouse = new Mouse();
    path: string;

    // path is where the test driver is installed.
    constructor(path: string) {
        this.path = path;
    }

    // Missing for a moment while a test turns Mochi off.
    get extension(): MochiExtension {
        return Main.extensionManager.lookup(UUID)?.stateObj as unknown as MochiExtension;
    }

    get mochi(): Character {
        return this.extension.mochi;
    }

    // Away from Mochi, on the primary monitor.
    corner(): Spot {
        const {x, y, width} = workArea();
        return [x + width * 0.2, y + 100];
    }

    async reset(move: MoveName = 'idle'): Promise<Character> {
        const {mochi} = this;
        const {x, width} = workArea();
        mochi.air = mochi.held = mochi.angry = false;
        mochi.h = 0;
        mochi.x = x + width / 2;
        mochi._throws = [];
        mochi._pesteredAt = -Infinity;
        mochi.play(move);
        mochi.length = 60;
        this.mouse.move(...this.corner());
        // Let the next frame put the clickable area in place.
        await sleep(0.25);
        return mochi;
    }

    async closeOverview(): Promise<void> {
        // GNOME can still open it by itself just after starting, so it has to stay closed for a while.
        let closedFor = 0;
        await until(() => {
            if (Main.overview.visible)
                Main.overview.hide();
            closedFor = Main.overview.visible || Main.layoutManager._startingUp ? 0 : closedFor + 1;
            return closedFor > 30;
        }, 30);
    }

    openWindow(...args: string[]): Gio.Subprocess {
        return Gio.Subprocess.new(['gjs', '-m', `${this.path}/testing/window.js`, ...args], Gio.SubprocessFlags.NONE);
    }
}
