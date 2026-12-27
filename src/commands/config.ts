import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {match} from 'ts-pattern';

import {attempt, report} from '../core/errors.js';
import {setMochiColor, setMochiOutfit} from '../looks/looks.js';

// The "mochi" command writes these small files. Watching them means no logging out after a change.
const FOLDER = GLib.build_filenamev([GLib.get_user_config_dir(), 'mochi']);
const NIGHT = '22:00 7:00';

type FileName = 'color' | 'wear' | 'sleep' | 'play' | 'met';

// In minutes after midnight.
export interface Night {
    from: number;
    to: number;
}

const pathOf = (name: FileName): string => GLib.build_filenamev([FOLDER, name]);

const isMissing = (thrown: unknown): boolean =>
    thrown instanceof GLib.Error && thrown.matches(Gio.io_error_quark(), Gio.IOErrorEnum.NOT_FOUND);

// Empty means the usual choice.
function read(name: FileName): string {
    const text = attempt(
        () => new TextDecoder().decode(Gio.File.new_for_path(pathOf(name)).load_contents(null)[1]).trim(),
        (reason, thrown) => isMissing(thrown)
            ? {kind: 'missing-file' as const, file: name}
            : {kind: 'cannot-read' as const, file: name, reason});
    return match(text)
        .with({kind: 'ok'}, ({value}) => value)
        .with({kind: 'error'}, ({error}) => {
            report(error);
            return '';
        })
        .exhaustive();
}

// Two times such as "23:00 7:00". Null means no bedtime.
function parseNight(text: string): Night | null {
    const times = text.match(/^(\d{1,2}):(\d{2}) (\d{1,2}):(\d{2})$/);
    if (!times)
        return null;
    const [h1, m1, h2, m2] = times.slice(1).map(Number);
    return {from: h1 * 60 + m1, to: h2 * 60 + m2};
}

function isNewYear(): boolean {
    const now = new Date();
    return now.getMonth() === 11 && now.getDate() === 31 || now.getMonth() === 0 && now.getDate() === 1;
}

export class Config {
    night: Night | null = null;
    _monitor: Gio.FileMonitor | null = null;
    _onChange: () => void;
    _onPlay: (wish: string) => void;

    constructor(onChange: () => void, onPlay: (wish: string) => void) {
        this._onChange = onChange;
        this._onPlay = onPlay;
        GLib.mkdir_with_parents(FOLDER, 0o755);
        this._watch(() => {
            this.load();
            const wish = this._takeWish();
            if (wish)
                this._onPlay(wish);
        });
        this.load();
        this._takeWish(); // Too late for one from before Mochi was here.
    }

    _watch(onChange: () => void): void {
        const monitor = attempt(
            () => Gio.File.new_for_path(FOLDER).monitor_directory(Gio.FileMonitorFlags.NONE, null),
            reason => ({kind: 'cannot-watch', reason}));
        match(monitor)
            .with({kind: 'ok'}, ({value}) => {
                this._monitor = value;
                value.connect('changed', onChange);
            })
            .with({kind: 'error'}, ({error}) => report(error))
            .exhaustive();
    }

    load(): void {
        const color = read('color');
        setMochiColor(/^#[0-9a-f]{6}$/i.test(color) ? color : null);
        setMochiOutfit(read('wear') || (isNewYear() ? 'party' : 'none'));
        this.night = parseNight(read('sleep') || NIGHT);
        this._onChange();
    }

    // "mochi play dance" leaves a wish here. It is removed, so it happens once.
    _takeWish(): string {
        const wish = read('play');
        if (wish)
            GLib.unlink(pathOf('play'));
        return wish;
    }

    // The first time ever, Mochi shows how to play.
    get isNew(): boolean {
        return !read('met');
    }

    remember(): void {
        const saved = attempt(() => GLib.file_set_contents(pathOf('met'), 'yes'), reason => ({kind: 'cannot-remember', reason}));
        match(saved)
            .with({kind: 'ok'}, () => {})
            .with({kind: 'error'}, ({error}) => report(error))
            .exhaustive();
    }

    get isNight(): boolean {
        if (!this.night)
            return false;
        const now = new Date();
        const minute = now.getHours() * 60 + now.getMinutes();
        const {from, to} = this.night;
        return from < to ? minute >= from && minute < to : minute >= from || minute < to;
    }

    destroy(): void {
        this._monitor?.cancel();
    }
}
