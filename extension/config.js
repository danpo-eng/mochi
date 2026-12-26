import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import {setMochiColor, setMochiOutfit} from './draw.js';

// The "mochi" command writes these small files. Watching them means no logging out after a change.
const FOLDER = GLib.build_filenamev([GLib.get_user_config_dir(), 'mochi']);
const NIGHT = '23:00 7:00';

function read(name) {
    try {
        const file = Gio.File.new_for_path(GLib.build_filenamev([FOLDER, name]));
        return new TextDecoder().decode(file.load_contents(null)[1]).trim();
    } catch {
        return ''; // No file means the usual choice.
    }
}

// Two times such as "23:00 7:00", in minutes after midnight. Null means no bedtime.
function parseNight(text) {
    const times = text.match(/^(\d{1,2}):(\d{2}) (\d{1,2}):(\d{2})$/);
    if (!times)
        return null;
    const [h1, m1, h2, m2] = times.slice(1).map(Number);
    return {from: h1 * 60 + m1, to: h2 * 60 + m2};
}

function isNewYear() {
    const now = new Date();
    return now.getMonth() === 11 && now.getDate() === 31 || now.getMonth() === 0 && now.getDate() === 1;
}

export class Config {
    constructor(onChange, onPlay) {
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

    _watch(onChange) {
        try {
            this._monitor = Gio.File.new_for_path(FOLDER).monitor_directory(Gio.FileMonitorFlags.NONE, null);
            this._monitor.connect('changed', onChange);
        } catch (error) {
            // The system can run out of file watchers. Changes then wait for the next login.
            console.warn(`Mochi cannot watch for changes: ${error.message}`);
        }
    }

    load() {
        const color = read('color');
        setMochiColor(/^#[0-9a-f]{6}$/i.test(color) ? color : null);
        setMochiOutfit(read('wear') || (isNewYear() ? 'party' : 'none'));
        this.night = parseNight(read('sleep') || NIGHT);
        this._onChange();
    }

    // "mochi play dance" leaves a wish here. It is removed, so it happens once.
    _takeWish() {
        const wish = read('play');
        if (wish)
            GLib.unlink(GLib.build_filenamev([FOLDER, 'play']));
        return wish;
    }

    // The first time ever, Mochi shows how to play.
    get isNew() {
        return !read('met');
    }

    remember() {
        try {
            GLib.file_set_contents(GLib.build_filenamev([FOLDER, 'met']), 'yes');
        } catch (error) {
            // On a full disk Mochi says hello as if you were new next time.
            console.warn(`Mochi cannot remember you: ${error.message}`);
        }
    }

    get isNight() {
        if (!this.night)
            return false;
        const now = new Date();
        const minute = now.getHours() * 60 + now.getMinutes();
        const {from, to} = this.night;
        return from < to ? minute >= from && minute < to : minute >= from || minute < to;
    }

    destroy() {
        this._monitor?.cancel();
    }
}
