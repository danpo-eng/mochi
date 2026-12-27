import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {check, sleep} from './checks.js';
import type {World} from './world.js';
import {insidePrimary, workArea} from './world.js';

export interface Screen {
    connector: string;
    mode: string;
    width: number;
    scales: number[];
}

export interface Placement {
    x: number;
    scale: number;
    primary: boolean;
    screen: Screen;
}

// What org.gnome.Mutter.DisplayConfig answers, as far as it is used here.
type ModeInfo = [id: string, width: number, height: number, rate: number, preferred: number, scales: number[], more: Record<string, unknown>];
type DisplayState = [serial: number, monitors: [names: string[], modes: ModeInfo[]][]];

// Changes the displays the way the Settings app does.
export async function configure(change: (screens: Screen[]) => Placement[]): Promise<void> {
    const call = (method: string, args: GLib.Variant | null) => new Promise<unknown>((resolve, reject) => Gio.DBus.session.call(
        'org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig', 'org.gnome.Mutter.DisplayConfig',
        method, args, null, Gio.DBusCallFlags.NONE, -1, null, (bus, result) => {
            try {
                resolve(bus?.call_finish(result).recursiveUnpack());
            } catch (error) {
                reject(error);
            }
        }));
    const [serial, monitors] = await call('GetCurrentState', null) as DisplayState;
    const screens = monitors.map(([[connector], modes]) => {
        const mode = modes.find(m => m[6]['is-current']) ?? modes[0];
        return {connector, mode: mode[0], width: mode[1], scales: mode[5]};
    });
    type Logical = [number, number, number, number, boolean, [string, string, Record<string, GLib.Variant>][]];
    const logical = change(screens).map(({x, scale, primary, screen}): Logical =>
        [x, 0, scale, 0, primary, [[screen.connector, screen.mode, {}]]]);
    const temporary = 1;
    await call('ApplyMonitorsConfig', new GLib.Variant('(uua(iiduba(ssa{sv}))a{sv})', [serial, temporary, logical, {}]));
    await sleep(2.5);
}

export async function works(world: World, where: string): Promise<void> {
    const mochi = await world.reset();
    await sleep(0.4);
    const {y, height} = workArea();
    const [, top] = mochi.hit.get_transformed_position();
    const gap = Math.abs(top + mochi.hit.height - (y + height));
    check(`stands on the floor ${where}`, insidePrimary(mochi) && gap < 4, `${Math.round(gap)} px off`);
    await world.mouse.tap(mochi);
    check(`can be tapped ${where}`, mochi.move === 'hop', mochi.move);
}
