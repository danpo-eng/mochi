import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {check, sleep, until} from '../testing/checks.js';
import type {World} from '../testing/world.js';
import {load} from '../testing/world.js';

export default async function (world: World): Promise<void> {
    const {extension: e} = world;
    const {TRICKS} = await load('acts/index');
    const [, listed] = GLib.file_get_contents(`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`);
    const list = new TextDecoder().decode(listed).match(/<<'THINGS'\n([^]*?)\nTHINGS/)?.[1] ?? '';
    const names = list.split('\n').map(line => line.split(' ')[0]);
    const missing = TRICKS.filter(k => !names.includes(k));
    const unknown = names.filter(k => ![...TRICKS, 'fly', 'friends'].some(known => known === k));
    check('mochi play knows every trick', !missing.length && !unknown.length, `${missing} ${unknown}`);
    const ask = (name: string) => Gio.Subprocess.new(
        [`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`, 'play', name], Gio.SubprocessFlags.NONE);
    const hour = (add: number) => `${(new Date().getHours() + add + 24) % 24}:00`;
    const bedtime = (times: string) => GLib.file_set_contents(`${GLib.get_user_config_dir()}/mochi/sleep`, times);
    bedtime(`${hour(-1)} ${hour(2)}`);
    await until(() => e.config.isNight, 5);
    const mochi = await world.reset('night');
    check('Mochi is asleep', mochi.move === 'night', mochi.move);
    ask('dance');
    check('mochi play dance wakes Mochi to dance', await until(() => mochi.move === 'dance', 5), mochi.move);
    bedtime('off');
    await until(() => !e.config.night, 5);
    await world.reset('idle');
    ask('friends');
    check('mochi play friends starts a visit', await until(() => e.show?.phase, 5));
    await sleep(1);
    const {show} = e;
    ask('friends');
    await sleep(1.5);
    check('one party at a time', e.show === show);
    show?.destroy();
    e.show = null;
}
