// Drives Mochi with a virtual mouse and writes one PASS or FAIL line per check.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import System from 'system';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import type {BatteryState} from '../../src/battery.js';
import type {Character} from '../../src/character.js';
import type MochiExtension from '../../src/extension.js';
import type {EventName, MoveName} from '../../src/types.js';

// The installed Mochi, not a second copy.
type Module<Name extends 'battery' | 'moves'> = {
    battery: typeof import('../../src/battery.js'),
    moves: typeof import('../../src/moves.js'),
}[Name];
const load = <Name extends 'battery' | 'moves'>(name: Name): Promise<Module<Name>> =>
    import(`file://${Main.extensionManager.lookup(UUID)?.path}/${name}.js`);

type Spot = [x: number, y: number];

interface Screen {
    connector: string;
    mode: string;
    width: number;
    scales: number[];
}

interface Placement {
    x: number;
    scale: number;
    primary: boolean;
    screen: Screen;
}

// What org.gnome.Mutter.DisplayConfig answers, as far as it is used here.
type ModeInfo = [id: string, width: number, height: number, rate: number, preferred: number, scales: number[], more: Record<string, unknown>];
type DisplayState = [serial: number, monitors: [names: string[], modes: ModeInfo[]][]];

declare global {
    var mochiTestStarted: boolean | undefined;
}

const UUID = 'mochi@desktop-pet';
const OUT = GLib.getenv('MOCHI_TEST_OUT');
const SUITES = (GLib.getenv('MOCHI_TEST_SUITES') ?? '').split(',');

function log(line: string): void {
    const stream = Gio.File.new_for_path(`${OUT}/log.txt`).append_to(Gio.FileCreateFlags.NONE, null);
    stream.write_all(new TextEncoder().encode(`${line}\n`), null);
    stream.close(null);
}
const check = (name: string, ok: unknown, detail: unknown = ''): void => log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
const sleep = (seconds: number): Promise<void> => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, seconds * 1000, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
async function until(condition: () => unknown, seconds: number): Promise<boolean> {
    for (const end = GLib.get_monotonic_time() + seconds * 1e6; GLib.get_monotonic_time() < end;) {
        if (condition())
            return true;
        await sleep(0.05);
    }
    return Boolean(condition());
}

const readFile = (path: string): string => new TextDecoder().decode(GLib.file_get_contents(path)[1]);
async function memoryMB(): Promise<number> {
    for (let i = 0; i < 3; i++) {
        System.gc();
        await sleep(0.5);
    }
    const usage = readFile('/proc/self/smaps_rollup');
    const kB = (name: string) => Number(usage.match(new RegExp(`^${name}:\\s+(\\d+)`, 'm'))?.[1]);
    // The system may move idle memory to swap, which would look like a drop.
    return (kB('Private_Dirty') + kB('Swap')) / 1024;
}

async function colorAt(x: number, y: number): Promise<{red: number, green: number, blue: number}> {
    const shooter = new Shell.Screenshot();
    return new Promise((resolve, reject) => shooter.pick_color(x, y, (_source, result) => {
        try {
            const found = shooter.pick_color_finish(result) as unknown as unknown[];
            resolve(found.find(v => typeof v === 'object') as {red: number, green: number, blue: number});
        } catch (error) {
            reject(error);
        }
    }));
}
async function screenshot(name: string, x: number, y: number, width: number, height: number): Promise<void> {
    const stream = Gio.File.new_for_path(`${OUT}/${name}.png`).replace(null, false, Gio.FileCreateFlags.NONE, null);
    const shooter = new Shell.Screenshot();
    await new Promise<void>((resolve, reject) => shooter.screenshot_area(x, y, width, height, stream, (_source, result) => {
        try {
            shooter.screenshot_area_finish(result);
            resolve();
        } catch (error) {
            reject(error);
        }
    }));
    stream.close(null);
}

class Mouse {
    _device: Clutter.VirtualInputDevice;

    constructor() {
        const backend = global.stage.context?.get_backend?.() ?? Clutter.get_default_backend();
        this._device = backend.get_default_seat().create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    }

    move(x: number, y: number): void {
        this._device.notify_absolute_motion(GLib.get_monotonic_time(), x, y);
    }

    press(button = 1): void {
        this._device.notify_button(GLib.get_monotonic_time(), button, Clutter.ButtonState.PRESSED);
    }

    release(button = 1): void {
        this._device.notify_button(GLib.get_monotonic_time(), button, Clutter.ButtonState.RELEASED);
    }

    async grab(who: Character): Promise<Spot> {
        const at = middleOf(who);
        this.move(...at);
        await sleep(0.15);
        this.press();
        await sleep(0.15);
        return at;
    }

    async tap(who: Character): Promise<void> {
        await this.grab(who);
        this.release();
        await sleep(0.2);
    }

    async throw(who: Character, dx: number, dy: number): Promise<void> {
        const [x, y] = await this.grab(who);
        for (let i = 1; i <= 5; i++) {
            this.move(x + dx * i / 5, y + dy * i / 5);
            await sleep(0.034);
        }
        this.release();
        await sleep(0.12);
    }
}

const workArea = () => Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
function middleOf(who: Character): Spot {
    const [x, y] = who.hit.get_transformed_position();
    return [x + who.hit.width / 2, y + who.hit.height / 2];
}
function insidePrimary(who: Character): boolean {
    const {x, y, width, height} = workArea();
    const [px, py] = middleOf(who);
    return px >= x && px < x + width && py >= y && py < y + height;
}

export default class MochiTest extends Extension {
    declare mouse: Mouse;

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
        this.mouse = new Mouse();
        if (SUITES.includes('gone')) {
            await sleep(3);
            check('Mochi stays away after uninstalling', !Main.extensionManager.lookup(UUID));
            return;
        }
        await until(() => this.extension?.mochi, 10);
        if (SUITES.includes('firstLogin'))
            await this._firstLogin();
        await this._closeOverview();

        const loaded = Main.extensionManager.lookup(UUID);
        check('Mochi loads', this.extension?.mochi && !loaded.error, loaded?.error ?? '');
        if (!this.extension?.mochi)
            return;
        this.mouse.move(...this._corner());
        for (const suite of SUITES.filter(s => s !== 'firstLogin')) {
            log(`# ${suite}`);
            await (Reflect.get(this, `_${suite}`) as () => Promise<void>).call(this);
            if (this.extension?.mochi)
                await this._reset();
        }
    }

    // Missing for a moment while a test turns Mochi off.
    get extension(): MochiExtension {
        return Main.extensionManager.lookup(UUID)?.stateObj as unknown as MochiExtension;
    }

    get mochi(): Character {
        return this.extension.mochi;
    }

    // Away from Mochi, on the primary monitor.
    _corner(): Spot {
        const {x, y, width} = workArea();
        return [x + width * 0.2, y + 100];
    }

    async _reset(move: MoveName = 'idle'): Promise<Character> {
        const {mochi} = this;
        const {x, width} = workArea();
        mochi.air = mochi.held = mochi.angry = false;
        mochi.h = 0;
        mochi.x = x + width / 2;
        mochi._throws = [];
        mochi._pesteredAt = -Infinity;
        mochi.play(move);
        mochi.length = 60;
        this.mouse.move(...this._corner());
        // Let the next frame put the clickable area in place.
        await sleep(0.25);
        return mochi;
    }

    async _closeOverview(): Promise<void> {
        // GNOME can still open it by itself just after starting, so it has to stay closed for a while.
        let closedFor = 0;
        await until(() => {
            if (Main.overview.visible)
                Main.overview.hide();
            closedFor = Main.overview.visible || Main.layoutManager._startingUp ? 0 : closedFor + 1;
            return closedFor > 30;
        }, 30);
    }

    // GNOME logs in to the overview. Mochi should wait there and greet when the desktop appears.
    async _firstLogin(): Promise<void> {
        log('# firstLogin');
        const {mochi} = this;
        check('Mochi is there after logging in', mochi, Main.extensionManager.lookup(UUID)?.error ?? '');
        if (!mochi)
            return;
        const inOverview = await until(() => Main.overview.visible && !Main.layoutManager._startingUp, 10);
        await sleep(5);
        Main.overview.hide();
        await until(() => !Main.overview.visible, 5);
        const {clock} = this.extension;
        await sleep(1);
        check('waits for the desktop to greet', inOverview && clock < 1 && mochi.bubble.visible && mochi.move === 'wave',
            `${mochi.move} after ${clock.toFixed(1)} s`);
        await screenshot('greeting', 0, 0, global.stage.width, global.stage.height);
        let busy = 0;
        for (let i = 0; i < 60; i++) {
            await sleep(0.5);
            busy += mochi.bubble.visible ? 0.5 : 0;
        }
        check('is mostly quiet in the first half minute', busy < 16, `spoke for ${busy} s`);
    }

    async _liveUninstall(): Promise<void> {
        const mochi = (command: string) => Gio.Subprocess.new(
            [`${GLib.get_home_dir()}/.local/bin/mochi`, command], Gio.SubprocessFlags.NONE);
        mochi('stop');
        check('mochi stop hides Mochi', await until(() => !this.extension?.mochi, 10));
        mochi('start');
        check('mochi start brings Mochi back', await until(() => this.extension?.mochi, 10));
        mochi('uninstall');
        check('leaves the running desktop when uninstalled', await until(() => !this.extension?.mochi, 10));
    }

    // Nobody reacts to the hints, so Mochi gives up teaching after a while.
    async _learned(): Promise<void> {
        check('stops teaching after a while', await until(() => this.extension.config.isNew === false, 40));
    }

    async _watchers(): Promise<void> {
        const folder = Object.getPrototypeOf(Gio.File.new_for_path('/'));
        const original = folder.monitor_directory;
        folder.monitor_directory = () => {
            throw new Error('no watchers left');
        };
        Main.extensionManager.disableExtension(UUID);
        await until(() => !this.extension.mochi, 5);
        Main.extensionManager.enableExtension(UUID);
        check('Mochi appears even without file watchers', await until(() => this.extension.mochi && this.extension.config, 5));
        if (original)
            folder.monitor_directory = original;
        Main.extensionManager.disableExtension(UUID);
        await until(() => !this.extension.mochi, 5);
        Main.extensionManager.enableExtension(UUID);
        check('and is normal again afterwards', await until(() => this.extension.config?._monitor, 5));
    }

    async _friendly(): Promise<void> {
        const {extension: e} = this;
        const says = (text: string) => until(() => this.mochi.bubble.visible && this.mochi.bubble.text.includes(text), 4);
        let mochi = await this._reset('idle');
        e._hint = 0;
        e._hintAt = 0;
        const {clock} = e;
        e.clock = 5;
        check('a new user is told to tap', await says('Tap me'), mochi.bubble.text);
        await this.mouse.tap(mochi);
        e._hintAt = 0;
        check('and then to throw', await says('throw me'), mochi.bubble.text);
        await this.mouse.throw(mochi, 60, -120);
        check('and then the lesson is over', await until(() => e._hint === 2, 3));
        e.clock = Math.max(clock, e.clock);
        this.mouse.move(...this._corner());

        mochi = await this._reset('sit');
        const {batteryEvent} = await load('battery');
        const at = (state: number, percent: number, present = true): BatteryState => ({state, percent, present});
        check('notices the charger', batteryEvent(at(2, 50), at(1, 50)) === 'plugged');
        check('notices a low battery once', batteryEvent(at(2, 16), at(2, 15)) === 'low' && !batteryEvent(at(2, 15), at(2, 14)));
        check('ignores a computer without a battery', !batteryEvent(at(2, 16, false), at(2, 5, false)));
        e._feel('low');
        check('asks for the charger', await says('plug us in'));
        mochi = await this._reset('sit');
        e._feel('plugged');
        check('enjoys the charger', mochi.move === 'pet', mochi.move);

        mochi = await this._reset('sit');
        e._year--;
        check('celebrates the new year', await until(() => mochi.move === 'party' && mochi.bubble.text.startsWith('Happy 2'), 4), mochi.bubble.text);
        await sleep(0.3);
        const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
        await screenshot('new-year', x - 20, y - 30, mochi.canvas.width + 40, mochi.canvas.height + 30);

        this.mochi.play('party');
        check('says it once', !mochi.cheer);
        const original = e.config.load;
        let loaded = 0;
        e.config.load = () => loaded++;
        e._day = 0;
        check('looks for a new outfit on a new day', await until(() => loaded === 1, 2));
        e.config.load = original;

        const met = Gio.File.new_for_path(`${GLib.get_user_config_dir()}/mochi/met`);
        if (met.query_exists(null))
            met.delete(null);
        met.make_directory(null); // Saving a file here now fails.
        let error = null;
        try {
            e.config.remember();
        } catch (e2) {
            error = e2;
        }
        check('keeps going when nothing can be saved', !error, error ?? '');
        met.delete(null);
        e.config.remember();

        mochi = await this._reset('sit');
        const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        settings.set_boolean('show-banners', false);
        await sleep(0.3);
        let started = 0;
        const start = e.start;
        e.start = () => started++;
        for (const name of Object.keys(e.due) as EventName[])
            e.due[name] = 0;
        const {TRICKS} = await load('moves');
        const loud = new Set<string>();
        const tricks: string[] = TRICKS;
        for (let i = 0; i < 100; i++) {
            e._choose();
            if (['build', 'rocket'].includes(mochi.move) || tricks.includes(mochi.move))
                loud.add(mochi.move);
        }
        check('Do Not Disturb keeps Mochi calm', loud.size === 0, [...loud]);
        check('Do Not Disturb keeps pestering and friends away', started === 0, started);
        settings.set_boolean('show-banners', true);
        await sleep(0.3);
        await this._reset('idle');
        e._choose();
        check('and they come back afterwards', started === 1, started);
        e.start = start;
        for (const name of Object.keys(e.due) as EventName[])
            e._plan(name);
    }

    async _wishes(): Promise<void> {
        const {extension: e} = this;
        const {TRICKS} = await load('moves');
        const [, listed] = GLib.file_get_contents(`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`);
        const names = new TextDecoder().decode(listed).match(/things="([^"]*)"/)?.[1].split(' ') ?? [];
        const missing = TRICKS.filter(k => !names.includes(k));
        const unknown = names.filter(k => ![...TRICKS, 'fly', 'friends', 'camp'].some(known => known === k));
        check('mochi play knows every trick', !missing.length && !unknown.length, `${missing} ${unknown}`);
        const ask = (name: string) => Gio.Subprocess.new(
            [`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`, 'play', name], Gio.SubprocessFlags.NONE);
        const hour = (add: number) => `${(new Date().getHours() + add + 24) % 24}:00`;
        const bedtime = (times: string) => GLib.file_set_contents(`${GLib.get_user_config_dir()}/mochi/sleep`, times);
        bedtime(`${hour(-1)} ${hour(2)}`);
        await until(() => e.config.isNight, 5);
        const mochi = await this._reset('night');
        check('Mochi is asleep', mochi.move === 'night', mochi.move);
        ask('dance');
        check('mochi play dance wakes Mochi to dance', await until(() => mochi.move === 'dance', 5), mochi.move);
        bedtime('off');
        await until(() => !e.config.night, 5);
        await this._reset('idle');
        ask('camp');
        check('mochi play camp starts camping', await until(() => e.show?.phase, 5));
        await sleep(1);
        const {show} = e;
        ask('friends');
        await sleep(1.5);
        check('one party at a time', e.show === show);
        show?.destroy();
        e.show = null;
    }

    async _doctor(): Promise<void> {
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
        await until(() => !this.extension.mochi, 5);
        ({text, status} = await ask());
        check('mochi doctor notices a hidden Mochi', status === 1 && text.includes('Fix: mochi start'), text);
        Main.extensionManager.enableExtension(UUID);
        check('and Mochi comes back', await until(() => this.extension.mochi, 5));
    }

    async _night(): Promise<void> {
        const {extension: e, mochi} = this;
        const command = (...words: string[]) => Gio.Subprocess.new(
            [`${GLib.getenv('MOCHI_TEST_ROOT')}/mochi`, ...words], Gio.SubprocessFlags.NONE);
        const hour = (add: number) => `${(new Date().getHours() + add + 24) % 24}:00`;
        await this._reset('nap');
        mochi.length = 4.4;
        check('falls asleep for a nap', await until(() => mochi.move === 'sleep', 6), mochi.move);
        check('a nap ends within a minute', mochi.length >= 30 && mochi.length <= 60, mochi.length);
        await sleep(1);
        check('naps in the bed', mochi.pose.bed === 1 && mochi.pose.cover === 1);
        mochi._rub = 300;
        mochi._stroke(0, 0);
        check('the pointer does not end a nap', mochi.move === 'sleep', mochi.move);
        mochi.length = 0;
        check('gets up after a nap', await until(() => mochi.move === 'getup', 2), mochi.move);
        check('and the bed goes away after a nap', await until(() => mochi.pose.bed === 0, 4));
        await this._reset('idle');
        command('sleep', hour(-1), hour(2));
        check('mochi sleep is picked up', await until(() => e.config.isNight, 5));
        const picture = (name: string) => {
            const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
            return screenshot(name, x - 20, y, mochi.canvas.width + 40, mochi.canvas.height);
        };
        mochi.length = 0;
        await until(() => mochi.move === 'bedtime' && mochi.t > 0.45, 3);
        await picture('night-1-bed');
        await until(() => mochi.t > 2.8, 3);
        await picture('night-2-yawn');
        check('goes to bed at night', await until(() => mochi.move === 'night', 6), mochi.move);
        await sleep(3);
        check('has a bed and a blanket', mochi.pose.bed === 1 && mochi.pose.cover === 1);
        await picture('night-3-asleep');
        e._mumbleAt = 0;
        check('mumbles while asleep', await until(() => mochi.bubble.visible && mochi.bubble.text.includes('…'), 2), mochi.bubble.text);
        await picture('night-4-mumble');
        await this.mouse.tap(mochi);
        check('a tap only makes Mochi mumble', mochi.move === 'night' && mochi.bubble.visible, mochi.move);
        await this.mouse.throw(mochi, 60, -60);
        check('can be carried while asleep', await until(() => mochi.move === 'bedtime', 4), mochi.move);
        check('and goes back to sleep there', await until(() => mochi.move === 'night', 6), mochi.move);
        await sleep(0.5);
        for (let i = 0; i < 4; i++)
            await this.mouse.tap(mochi);
        check('no number of taps wakes Mochi', mochi.move === 'night', mochi.move);
        command('play', 'hug');
        check('mochi play wakes Mochi', await until(() => mochi.move === 'hug', 5), mochi.move);
        check('and the bed goes away', await until(() => mochi.pose.bed === 0, 2));
        this.mouse.move(...this._corner());
        check('then goes straight back to bed', await until(() => mochi.move === 'night', 12), mochi.move);
        await this._reset('sit');
        await this.mouse.throw(mochi, 60, -60);
        this.mouse.move(...this._corner());
        check('picking up an awake Mochi at bedtime does not keep Mochi up', await until(() => mochi.move === 'night', 10), mochi.move);
        command('sleep', hour(3), hour(4));
        check('wakes up in the morning', await until(() => mochi.move === 'morning', 5), mochi.move);
        await sleep(0.8);
        await picture('night-5-morning');
        command('sleep', 'off');
        check('mochi sleep off means no bedtime', await until(() => e.config.night === null, 5));
    }

    async _colors(): Promise<void> {
        const mochi = await this._reset('idle');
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

    async _overview(): Promise<void> {
        const mochi = await this._reset('sit');
        const spot = middleOf(mochi);
        Main.overview.show();
        await until(() => Main.overview.visible && !Main.overview.animationInProgress, 5);
        await sleep(0.7);
        const picked = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, ...spot);
        check('never covers the dock in the overview', picked !== mochi.hit);
        const {clock} = this.extension;
        await sleep(1.5);
        check('pauses in the overview', this.extension.clock === clock);
        await screenshot('overview', 0, 0, global.stage.width, global.stage.height);
        await this._closeOverview();
        check('goes on after the overview', await until(() => this.extension.clock > clock, 2));
        await this.mouse.tap(mochi);
        check('can be tapped after the overview', mochi.move === 'hop', mochi.move);
    }

    async _bubbles(): Promise<void> {
        const {x, y, width, height} = workArea();
        const longest = 'I am a really chatty friend with a lot to say today!';
        const mochi = await this._reset();
        const top = height - 100;
        for (const [where, px, h] of [['left', x, 0], ['right', x + width, 0], ['top left', x, top], ['top right', x + width, top]] as [string, number, number][]) {
            mochi.play('hang');
            mochi.length = 60;
            mochi.x = px;
            mochi.h = h;
            mochi.say(longest, 2);
            await sleep(0.4);
            const [bx, by] = mochi.bubble.get_transformed_position();
            const {width: bw, height: bh} = mochi.bubble;
            check(`the bubble fits at the ${where}`, bx >= x && bx + bw <= x + width && by >= y && by + bh <= y + height,
                [bx, by, bw, bh].map(Math.round).join());
        }
    }

    // Plays eight hours in fast forward and looks at how much attention Mochi asks for.
    async _day(): Promise<void> {
        const {extension: e, mochi} = this;
        const hours = 8, step = 0.1;
        GLib.source_remove(e._timer ?? 0);
        e._timer = null;
        const time: Partial<Record<MoveName, number>> = {}, events = {visit: 0, camp: 0, pester: 0};
        let talking = 0, bubbles = 0, wasTalking = false, angry = 0, showing = 0;
        const start = e.start.bind(e);
        e.start = (name: EventName) => {
            events[name]++;
            start(name);
        };
        for (let i = 0; i < hours * 3600 / step; i++) {
            e._last = GLib.get_monotonic_time() - step * 1e6;
            e._tick();
            time[mochi.move] = (time[mochi.move] ?? 0) + step;
            const talks = mochi.bubble.visible;
            talking += talks ? step : 0;
            bubbles += talks && !wasTalking ? 1 : 0;
            wasTalking = talks;
            angry += mochi.angry ? step : 0;
            showing += e.show ? step : 0;
            if (i % 2000 === 0)
                await sleep(0.01);
        }
        Reflect.deleteProperty(e, 'start');
        e._last = GLib.get_monotonic_time();
        e._schedule(33);
        const total = hours * 3600;
        const share = (seconds: number) => `${(seconds / total * 100).toFixed(1)}%`;
        for (const [move, seconds] of (Object.entries(time) as [string, number][]).sort((a, b) => b[1] - a[1]).slice(0, 12))
            log(`  ${share(seconds)} ${move}`);
        log(`  per hour: ${Object.entries(events).map(([k, n]) => `${(n / hours).toFixed(1)} ${k}`).join(', ')}, ${(bubbles / hours).toFixed(0)} bubbles`);
        const calm = (['sit', 'sleep', 'idle', 'nap', 'getup', 'campsit', 'campsleep'] as MoveName[]).reduce((sum, k) => sum + (time[k] ?? 0), 0);
        check('is calm for more than half of the day', calm / total > 0.5, share(calm));
        check('but also moves around a lot', calm / total < 0.88, share(calm));
        check('talks little', talking / total < 0.1, share(talking));
        check('pesters at most three times an hour', events.pester / hours <= 3, events.pester);
        check('friends and camping stay occasional', showing / total < 0.15, share(showing));
        check('there is a campfire at least every hour', events.camp / hours >= 1, events.camp);
        check('is never angry without a reason', angry === 0);
    }

    async _moves(): Promise<void> {
        const {MOVES} = await load('moves');
        // These need a goal, a route or a friend, and are covered by the other suites.
        const skipped = ['rocket', 'float', 'pester', 'toss'];
        for (const name of (Object.keys(MOVES) as MoveName[]).filter(k => MOVES[k].motion !== 'travel' && !skipped.includes(k))) {
            const mochi = await this._reset(name);
            await sleep(1);
            if (['sit', 'sleep', 'hug', 'balloon', 'sulk'].includes(name))
                await screenshot(`move-${name}`, Math.round(mochi.x - 130), Math.round(global.stage.height - 230), 260, 230);
        }
        check('every move plays', true);
        const mochi = await this._reset();
        mochi.flyAround();
        check('builds a rocket', mochi.move === 'build', mochi.move);
        check('takes off', await until(() => mochi.move === 'rocket' && mochi.h > 100, 8), mochi.move);
        check('the rocket pops and Mochi falls', await until(() => mochi.air, 20), mochi.move);
        check('lands with a splat', await until(() => mochi.move === 'splat', 5), mochi.move);
    }

    // Wherever and whenever Mochi is picked up, letting go must always end on the floor.
    async _pickUp(): Promise<void> {
        const {mouse} = this;
        const stuck: string[] = [];
        const starts: Partial<Record<MoveName, number>> = {
            idle: 0, sit: 0, walk: 0, nap: 0, sleep: 0, night: 0, getup: 0, build: 0, hop: 0, dance: 0, balloon: 0, splat: 0,
            rocket: 200, float: 200, pester: 200, hang: 300,
        };
        for (const [move, height] of Object.entries(starts) as [MoveName, number][]) {
            const mochi = await this._reset();
            const {x, width} = workArea();
            mochi.goal = x + width / 2 + 300;
            mochi._route = [[x + width / 2 + 200, 250]];
            mochi._target = [x + width / 2 + 200, 250];
            mochi._then = null;
            mochi.play(move);
            mochi.length = 60;
            mochi.h = height;
            await sleep(0.3);
            const [px, py] = middleOf(mochi);
            mouse.move(px, py);
            mouse.press();
            await sleep(0.1);
            for (let i = 1; i <= 8; i++) {
                mouse.move(px, py - i * 12);
                await sleep(0.035);
            }
            await sleep(0.4);
            const held = mochi.held;
            mouse.release();
            const down = await until(() => !mochi.held && !mochi.air && mochi.h === 0, 4);
            if (!held || !down)
                stuck.push(`${move}: held ${held}, then ${mochi.move} at ${Math.round(mochi.h)}`);
        }
        check('always falls when let go', stuck.length === 0, stuck.join('; '));

        const mochi = await this._reset('sleep');
        mouse.press(); // Away from Mochi: only the pressed button matters here.
        await sleep(0.1);
        for (let i = 0; i < 2; i++) {
            mochi.play(i ? 'idle' : 'sleep');
            mochi._press = {px: -100, py: -100, x: mochi.x, h: 200};
            mochi._heldStep(0.03);
            mochi._press = null;
            mochi._vx = mochi._vh = 0; // A gentle drop, not a throw.
            mochi._letGo();
        }
        mouse.release();
        // Checked on landing, because Mochi may also pick a nap by chance later.
        await until(() => !mochi.air, 5);
        check('a sleeping Mochi caught twice still goes back to bed', mochi.move === 'nap', mochi.move);

        for (const move of ['nap', 'bedtime'] as const) {
            await this._reset(move);
            await mouse.tap(mochi);
            check(`a tap does not stop ${move}`, mochi.move === move && mochi.bubble.visible, mochi.move);
            await mouse.throw(mochi, 60, -60);
            mouse.move(...this._corner());
            await until(() => !mochi.air, 5);
            check(`being picked up does not stop ${move}`, mochi.move === move, mochi.move);
        }
        await this._reset('sleep');
        mochi._backToBed = 'nap';
        mochi._letGo();
        mochi._crashed = true;
        await until(() => !mochi.air, 5);
        check('bumping into a wall does not end a nap', mochi.move === 'nap', mochi.move);

        await this._reset('rocket');
        mochi.h = 300;
        mochi._tap();
        const height = mochi.h;
        mochi._tap();
        check('a popped rocket does not pop again', mochi.air && mochi.h === height, mochi.h - height);
    }

    async _mousePlay(): Promise<void> {
        const {mouse} = this;
        let mochi = await this._reset();
        await mouse.tap(mochi);
        check('a tap gives hearts', mochi.move === 'hop' && mochi.particles.length > 0, mochi.move);

        mochi = await this._reset('sit');
        const [x, y] = middleOf(mochi);
        for (let i = 0; i < 30; i++) {
            mouse.move(x + (i % 2 ? 20 : -20), y);
            await sleep(0.03);
        }
        check('rubbing pets', await until(() => mochi.move === 'pet', 1), mochi.move);

        mochi = await this._reset();
        mouse.move(...middleOf(mochi));
        await sleep(0.15);
        mouse.press(3);
        await sleep(0.1);
        mouse.release(3);
        await sleep(0.2);
        check('right click does a trick', mochi.move !== 'idle', mochi.move);

        mochi = await this._reset();
        const [gx, gy] = await mouse.grab(mochi);
        for (let i = 1; i <= 20; i++) {
            mouse.move(gx, gy - i * 8);
            await sleep(0.035);
        }
        await sleep(0.4);
        check('dragging lifts', mochi.held && mochi.h > 120, Math.round(mochi.h));
        mouse.release();
        await sleep(0.2);
        check('letting go drops gently', await until(() => !mochi.air && mochi.h === 0, 4) && !mochi.angry);

        mochi = await this._reset();
        const picked = (px: number, py: number) => global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, px, py);
        await sleep(0.2);
        const [bx, by] = middleOf(mochi);
        check('the body takes clicks', picked(bx, by) === mochi.hit);
        check('the space beside it does not', ![mochi.hit, mochi.canvas].some(actor => actor === picked(bx + 75, by)));
    }

    async _temper(): Promise<void> {
        const {mouse} = this;
        const landed = (mochi: Character) => until(() => !mochi.air, 8);
        let mochi = await this._reset();
        await mouse.throw(mochi, -350, -250);
        check('a hard throw flies', mochi.air);
        await landed(mochi);
        check('one hard throw is forgiven', !mochi.angry, mochi.move);
        for (let i = 0; i < 2; i++) {
            const {x, width} = workArea();
            mochi.play('idle');
            mochi.x = x + width / 2;
            await sleep(0.2);
            await mouse.throw(mochi, -350, -250);
            await landed(mochi);
        }
        check('three hard throws anger', mochi.angry && mochi.move === 'sulk', mochi.move);
        await mouse.tap(mochi);
        check('a tap gives a cookie', mochi.move === 'cookie', mochi.move);
        check('the cookie is forgiveness', await until(() => !mochi.angry, 8));

        mochi = await this._reset();
        const {x, y, width, height} = workArea();
        const spot: Spot = [x + width * 0.35, y + height * 0.5];
        mouse.move(...spot);
        this.extension.start('pester');
        let nearest = Infinity;
        for (let i = 0; i < 120; i++) {
            await sleep(0.05);
            const [mx, my] = middleOf(mochi);
            nearest = Math.min(nearest, Math.hypot(mx - spot[0], my - spot[1]));
        }
        check('pestering never covers the pointer', nearest > 70, `${Math.round(nearest)} px`);
        await mouse.tap(mochi);
        check('a tap ends pestering', mochi.move === 'float', mochi.move);
        await until(() => mochi.h === 0, 15);

        mochi = await this._reset();
        this.extension.start('pester');
        await sleep(3);
        await mouse.throw(mochi, 350, -150);
        await landed(mochi);
        check('a hard throw while pestering angers', mochi.angry, mochi.move);
        mochi.t = mochi.length - 0.1;
        check('anger fades alone', await until(() => !mochi.angry, 2));
    }

    async _hanging(): Promise<void> {
        const mochi = await this._reset();
        this.extension.trick('hang');
        check('reaches the top and hangs', await until(() => mochi.move === 'hang', 20), mochi.move);
        await sleep(1);
        await this.mouse.tap(mochi);
        check('a tap makes it fall', mochi.air);
        check('goes splat', await until(() => mochi.move === 'splat', 5), mochi.move);
        check('gets up again', await until(() => mochi.move !== 'splat', 5));
    }

    async _shows(): Promise<void> {
        const actors = () => Main.layoutManager.uiGroup.get_n_children();
        const before = actors();
        for (const [kind, phases] of [
            ['visit', ['arrive', 'hello', 'ball', 'dance', 'chase', 'laugh', 'goodbye', 'leave']],
            ['camp', ['arrive', 'build', 'roast', 'sleep', 'wake', 'pack', 'goodbye', 'leave']],
        ] as [EventName, string[]][]) {
            await this._reset();
            this.extension.start(kind);
            const {show} = this.extension;
            const seen = new Set<string>();
            if (!show)
                return check(`${kind} starts`, false);
            const finished = await until(() => {
                seen.add(show.phase);
                if (['roast', 'ball'].includes(show.phase) && show.t > 5 && !seen.has('photo')) {
                    seen.add('photo');
                    const {x, width} = workArea();
                    const left = Math.max(x, Math.min(x + width - 700, Math.round(show.middle - 350)));
                    screenshot(`show-${kind}`, left, global.stage.height - 220, 700, 220).catch(logError);
                }
                return !this.extension.show;
            }, 200);
            check(`${kind} runs to the end`, finished && phases.every(p => seen.has(p)), phases.filter(p => !seen.has(p)).join());
        }
        await this._reset();
        this.extension.start('visit');
        await sleep(6);
        this.mochi.angry = true;
        this.mochi.play('sulk');
        check('anger sends friends home', await until(() => !this.extension.show, 45));
        check('no actors are left behind', actors() === before, `${before} then ${actors()}`);
    }

    async _lifecycle(): Promise<void> {
        const actors = () => Main.layoutManager.uiGroup.get_n_children();
        Main.extensionManager.disableExtension(UUID);
        await sleep(0.5);
        const without = actors();
        const off = () => !this.extension?.mochi && !this.extension?._timer && actors() === without;
        Main.extensionManager.enableExtension(UUID);
        await sleep(0.5);
        for (const [name, start, seconds] of [
            ['a visit', () => this.extension.start('visit'), 6],
            ['camping', () => this.extension.start('camp'), 10],
            ['a drag', async () => {
                const [x, y] = await this.mouse.grab(this.mochi);
                this.mouse.move(x + 40, y - 150);
            }, 0.3],
        ] as [string, () => unknown, number][]) {
            await this._reset();
            await start();
            await sleep(seconds);
            Main.extensionManager.disableExtension(UUID);
            await sleep(0.5);
            this.mouse.release();
            check(`disabling during ${name} cleans up`, off(), `${without} then ${actors()}`);
            Main.extensionManager.enableExtension(UUID);
            check(`enabling after ${name} works`, await until(() => this.extension?.mochi, 3));
        }

        const cli = (verb: string) => Gio.Subprocess.new(['gnome-extensions', verb, UUID], Gio.SubprocessFlags.NONE);
        cli('disable');
        check('can be turned off from a terminal', await until(() => !this.extension?.mochi, 10));
        cli('enable');
        check('can be turned on from a terminal', await until(() => this.extension?.mochi, 10));

        // The screen lock switches the session mode, which unloads and reloads extensions.
        Main.sessionMode.pushMode('unlock-dialog');
        await sleep(1);
        check('is gone while the screen is locked', !this.extension?.mochi);
        Main.sessionMode.popMode('unlock-dialog');
        check('is back after unlocking', await until(() => this.extension?.mochi, 5));
    }

    _openWindow(...args: string[]): Gio.Subprocess {
        return Gio.Subprocess.new(['gjs', '-m', `${this.path}/window.js`, ...args], Gio.SubprocessFlags.NONE);
    }

    // Mochi should not disturb work in a window behind it.
    async _windows(): Promise<void> {
        const {mouse} = this;
        const mochi = await this._reset();
        const app = this._openWindow();
        const opened = () => global.get_window_actors().map(a => a.meta_window).find(w => w?.get_wm_class() !== null);
        const ready = await until(opened, 20);
        check('a window opens', ready);
        await sleep(1);
        const window = opened();
        if (!ready || !window) {
            app.force_exit();
            return;
        }
        window.activate(global.get_current_time());
        await until(() => global.display.focus_window === window, 5);
        const floor = () => workArea().y + workArea().height;
        const middle = workArea().x + workArea().width / 2;

        window.move_frame(true, Math.round(middle - 350), floor() - window.get_frame_rect().height);
        await sleep(0.5);
        await mouse.tap(mochi);
        check('tapping keeps the keyboard in the window', global.display.focus_window === window && mochi.move === 'hop');
        await this._reset();
        const [x, y] = middleOf(mochi);
        const beside = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x + 75, y);
        check('clicks beside Mochi reach the window', (window.get_compositor_private() as unknown as Clutter.Actor).contains(beside), beside);

        window.move_frame(true, Math.round(middle - 350), workArea().y + 20);
        await sleep(0.5);
        await this._reset('sit');
        const before = window.get_frame_rect();
        const [fromX, fromY] = [before.x + 200, before.y + 20];
        mouse.move(fromX, fromY);
        await sleep(0.2);
        mouse.press();
        for (let i = 1; i <= 40; i++) {
            mouse.move(fromX + (x - fromX) * i / 40, fromY + (y - fromY) * i / 40);
            await sleep(0.03);
        }
        for (let i = 0; i < 30; i++) {
            mouse.move(x + (i % 2 ? 20 : -20), y);
            await sleep(0.03);
        }
        const during = mochi.move;
        mouse.release();
        await sleep(0.3);
        const after = window.get_frame_rect();
        check('a window can be dragged over Mochi', after.y - before.y > 200 && during === 'sit', `${after.y - before.y} px, ${during}`);
        app.force_exit();
        await until(() => !opened(), 5);
    }

    async _fullscreen(): Promise<void> {
        const {mochi} = this;
        const window = this._openWindow('fullscreen');
        const covered = await until(() => Main.layoutManager.primaryMonitor?.inFullscreen, 15);
        check('a full-screen window opens', covered);
        await sleep(1.5);
        const {clock} = this.extension;
        await sleep(3);
        check('hides and pauses under full screen', !mochi.canvas.visible && this.extension.clock === clock);
        window.force_exit();
        check('returns after full screen', await until(() => mochi.canvas.visible && this.extension.clock > clock, 6));
    }

    // Changes the displays the way the Settings app does.
    async _configure(change: (screens: Screen[]) => Placement[]): Promise<void> {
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

    async _works(where: string): Promise<void> {
        const mochi = await this._reset();
        await sleep(0.4);
        const {y, height} = workArea();
        const [, top] = mochi.hit.get_transformed_position();
        const gap = Math.abs(top + mochi.hit.height - (y + height));
        check(`stands on the floor ${where}`, insidePrimary(mochi) && gap < 4, `${Math.round(gap)} px off`);
        await this.mouse.tap(mochi);
        check(`can be tapped ${where}`, mochi.move === 'hop', mochi.move);
    }

    async _scaling(): Promise<void> {
        for (const wanted of [2, 1.25, 1]) {
            let scale = 1;
            await this._configure(([screen]) => {
                scale = screen.scales.reduce((a, b) => Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a);
                return [{x: 0, scale, primary: true, screen}];
            });
            await this._works(`at scale ${scale.toFixed(2)}`);
        }
    }

    async _monitors(): Promise<void> {
        check('there are two monitors', Main.layoutManager.monitors.length === 2);
        await this._works('with two monitors');
        const {left, right} = {left: workArea().x, right: workArea().x + workArea().width};
        const mochi = await this._reset();
        await this.mouse.throw(mochi, 350, -100);
        await until(() => !mochi.air, 8);
        check('a throw stays on its monitor', mochi.x >= left && mochi.x <= right, Math.round(mochi.x));

        const both = (second: boolean) => ([a, b]: Screen[]): Placement[] => [
            {x: 0, scale: 1, primary: !second, screen: a}, {x: a.width, scale: 1, primary: second, screen: b},
        ];
        await this._configure(both(true));
        check('follows the primary monitor', await until(() => insidePrimary(this.mochi), 3));
        await this._works('after the primary monitor moved');
        this.extension.start('visit');
        await sleep(5);
        await this._configure(([a]) => [{x: 0, scale: 1, primary: true, screen: a}]);
        check('survives unplugging during a visit', await until(() => insidePrimary(this.mochi), 3));
        check('the visit still ends', await until(() => !this.extension.show, 150));
        await this._configure(both(false));
        await this._works('after plugging back in');
    }

    async _soak(): Promise<void> {
        const minutes = Number(GLib.getenv('MOCHI_TEST_SOAK') ?? 20);
        const end = GLib.get_monotonic_time() + minutes * 60e6;
        const samples: number[] = [];
        while (GLib.get_monotonic_time() < end) {
            for (const kind of ['visit', 'camp'] as const) {
                await this._reset();
                this.extension.start(kind);
                await until(() => !this.extension.show, 200);
            }
            for (let i = 0; i < 10; i++) {
                Main.extensionManager.disableExtension(UUID);
                await until(() => !this.extension?.mochi, 5);
                Main.extensionManager.enableExtension(UUID);
                await until(() => this.extension?.mochi, 5);
            }
            samples.push(await memoryMB());
            log(`memory ${samples[samples.length - 1].toFixed(1)} MB`);
        }
        // The first round still fills caches.
        const growth = samples[samples.length - 1] - samples[1];
        check(`memory stays flat over ${minutes} minutes`, growth < 10, `${growth.toFixed(1)} MB`);
    }
}
