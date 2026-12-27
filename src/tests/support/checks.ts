// One PASS or FAIL line per check, in log.txt.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import System from 'system';

const OUT = GLib.getenv('MOCHI_TEST_OUT');

export function log(line: string): void {
    const stream = Gio.File.new_for_path(`${OUT}/log.txt`).append_to(Gio.FileCreateFlags.NONE, null);
    stream.write_all(new TextEncoder().encode(`${line}\n`), null);
    stream.close(null);
}
export const check = (name: string, ok: unknown, detail: unknown = ''): void => log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
export const sleep = (seconds: number): Promise<void> => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, seconds * 1000, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
export async function until(condition: () => unknown, seconds: number): Promise<boolean> {
    for (const end = GLib.get_monotonic_time() + seconds * 1e6; GLib.get_monotonic_time() < end;) {
        if (condition())
            return true;
        await sleep(0.05);
    }
    return Boolean(condition());
}

const readFile = (path: string): string => new TextDecoder().decode(GLib.file_get_contents(path)[1]);
export async function memoryMB(): Promise<number> {
    for (let i = 0; i < 3; i++) {
        System.gc();
        await sleep(0.5);
    }
    const usage = readFile('/proc/self/smaps_rollup');
    const kB = (name: string) => Number(usage.match(new RegExp(`^${name}:\\s+(\\d+)`, 'm'))?.[1]);
    // The system may move idle memory to swap, which would look like a drop.
    return (kB('Private_Dirty') + kB('Swap')) / 1024;
}

export async function colorAt(x: number, y: number): Promise<{red: number, green: number, blue: number}> {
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
export async function screenshot(name: string, x: number, y: number, width: number, height: number): Promise<void> {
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
