import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {check, colorAt, screenshot, sleep} from '../support/checks.js';
import type {World} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const mochi = await world.reset('idle');
    const colors = {
        pink: '#f59ab5', peach: '#f7b78b', yellow: '#f4cf5d', mint: '#86d3ae', blue: '#7fb6ea',
        lavender: '#b39be6', cream: '#f3e3cd', gray: '#a9adb8', '#101030': null, coral: '#e07f5e',
    };
    for (const [name, hex] of Object.entries(colors)) {
        Gio.Subprocess.new([`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`, 'color', name], Gio.SubprocessFlags.NONE);
        await sleep(1.5);
        const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
        const {width, height} = mochi.canvas;
        await screenshot(`color-${name.replace('#', '')}`, x, y, width, height);
        if (!hex)
            continue;
        // The belly, below the mouth.
        const {red, green, blue} = await colorAt(x + width / 2, y + height * 0.8);
        const off = [red, green, blue].map((v, i) => Math.abs(v - parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16)));
        check(`mochi color ${name} shows on screen`, Math.max(...off) < 8, `${red} ${green} ${blue}`);
    }
}
