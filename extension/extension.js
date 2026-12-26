import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Character, bounds, greeting} from './character.js';
import {Battery} from './battery.js';
import {Config} from './config.js';
import {TRICKS, between, clamp, pick} from './moves.js';
import {Camp, Visit} from './shows.js';
import {CAMP_MINUTES, HABITS, PESTER_MINUTES, PHRASES, VISIT_MINUTES} from './settings.js';

const FAST_MS = 33;
const CALM_MS = 100;
const SLEEP_MS = 150;
const PAUSED_MS = 500;
const STAY_UP_MINUTES = 15; // after being woken at night
const MUMBLE_MINUTES = [3, 8];
const MUMBLES = ['mmm… cookies…', 'five more minutes…', 'no, YOU are squishy…', 'wait for me, Pinch…', 'so many marshmallows…'];
const HINTS = ['I\'m Mochi! Tap me!', 'Hehe! Now pick me up and throw me!'];
const HINT_SECONDS = 12;
const HINT_LIMIT = 50; // seconds, then Mochi stops teaching
const EVENTS = {pester: PESTER_MINUTES, visit: VISIT_MINUTES, camp: CAMP_MINUTES};

function weighted(table) {
    let roll = Math.random() * Object.values(table).reduce((a, b) => a + b);
    for (const [key, weight] of Object.entries(table)) {
        roll -= weight;
        if (roll < 0)
            return key;
    }
    return Object.keys(table)[0];
}

function pointerIsFree() {
    const [px, py, mods] = global.get_pointer();
    const {edgeLeft, edgeRight, y, floor} = bounds();
    return !(mods & Clutter.ModifierType.BUTTON1_MASK) &&
        px >= edgeLeft && px < edgeRight && py >= y && py < floor;
}

export default class MochiExtension extends Extension {
    enable() {
        this.clock = 0;
        this.show = null;
        this.due = {};
        for (const name of Object.keys(EVENTS))
            this._plan(name);
        const {left, right} = bounds();
        this.mochi = new Character('mochi', (left + right) / 2, () => this._choose());
        this.config = new Config(() => this.mochi.canvas.queue_repaint(), name => this._grant(name));
        this._awakeUntil = 0;
        this.mochi.onTouch = () => {
            this._awakeUntil = this.clock + STAY_UP_MINUTES * 60;
            if (this._hint === 0)
                this._nextHint(3);
        };
        this.mochi.onDrop = () => this._hint === 1 && this._nextHint(4);
        this._hint = this.config.isNew ? 0 : HINTS.length;
        this._hintAt = 5;
        this._year = new Date().getFullYear();
        this._day = new Date().getDate();
        this._notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this.battery = new Battery(event => this._feel(event));
        this.mochi.onAsk = () => this.show || this.trick();
        // When GNOME shuts down it destroys Mochi without calling disable().
        this.mochi.canvas.connect('destroy', () => this._stop());
        this.mochi.play('wave');
        this.mochi.say(greeting(), 4);
        this._last = GLib.get_monotonic_time();
        this._tick();
        this._schedule(FAST_MS);
    }

    disable() {
        this._stop();
        this.battery.destroy();
        this.battery = null;
        this._notifications = null;
        this.config.destroy();
        this.config = null;
        this.show?.destroy();
        this.show = null;
        this.mochi.destroy();
        this.mochi = null;
    }

    _stop() {
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = null;
    }

    start(name) {
        if (name === 'pester')
            this.mochi.pester();
        else
            this.show = name === 'camp' ? new Camp(this.mochi) : new Visit(this.mochi);
    }

    trick(name = pick(TRICKS.filter(k => k !== this._lastTrick))) {
        this._lastTrick = name;
        this.mochi.trick(name);
    }

    _nextHint(wait) {
        this._hint++;
        this._hintAt = this.clock + wait;
        if (this._hint === HINTS.length)
            this.config.remember();
    }

    _teach() {
        if (this.clock > HINT_LIMIT) {
            this._hint = HINTS.length;
            this.config.remember();
        } else if (this.clock > this._hintAt && this.mochi.canAct) {
            this._hintAt = this.clock + HINT_SECONDS;
            this.mochi.say(HINTS[this._hint], 3.5);
        }
    }

    // Do Not Disturb also counts for Mochi: no pestering, no visitors, no small talk.
    get _quiet() {
        return !this._notifications.get_boolean('show-banners');
    }

    _feel(battery) {
        if (this.show || this._quiet || this.mochi.angry || !this.mochi.canAct || this.mochi.move === 'night')
            return;
        if (battery === 'plugged') {
            this.mochi.play('pet');
            this.mochi.say(pick(['Mmm, electricity!', 'Yum! Thank you!']), 3);
        } else {
            this.mochi.play('sit');
            this.mochi.say('My battery is low… can you plug us in?', 6);
        }
    }

    _celebrate() {
        this._year = new Date().getFullYear();
        this._awakeUntil = this.clock + STAY_UP_MINUTES * 60;
        if (this.show || this._quiet || !this.mochi.canAct)
            return;
        this.trick('party');
        this.mochi.cheer = `Happy ${this._year}!`;
    }

    // Asked for from the terminal.
    _grant(name) {
        if (this.show || this.mochi.angry || !this.mochi.canAct)
            return this.mochi.say(this.mochi.angry ? 'Hmph. Cookie first.' : 'One moment!', 2);
        this.mochi.onTouch();
        if (name === 'friends' || name === 'camp')
            this.start(name === 'camp' ? 'camp' : 'visit');
        else if (name === 'fly')
            this.mochi.flyAround();
        else if (TRICKS.includes(name))
            this.trick(name);
    }

    _plan(name) {
        this.due[name] = this.clock + between(...EVENTS[name]) * 60;
    }

    _choose() {
        if (this.show)
            return this.show.assign(this.mochi);
        if (this._shouldSleep()) {
            this._mumbleAt = this.clock + between(...MUMBLE_MINUTES) * 60;
            return this.mochi.play('bedtime');
        }
        if (this._hint < HINTS.length)
            return this.mochi.play('idle');
        const quiet = this._quiet;
        const event = Object.keys(EVENTS).find(name => this.clock > this.due[name]);
        if (event && !quiet && pointerIsFree()) {
            this._plan(event);
            return this.start(event);
        }
        let habit = weighted(HABITS);
        if (quiet && ['fly', 'trick'].includes(habit))
            habit = 'sit';
        const {left, right} = bounds();
        if (habit === 'walk') {
            this.mochi.goTo(between(left, right));
        } else if (habit === 'fly') {
            this.mochi.flyAround();
        } else if (habit === 'trick') {
            this.trick();
        } else {
            this.mochi.play(habit);
            if (habit !== 'yawn' && !quiet && Math.random() < 0.15)
                this.mochi.say(pick(PHRASES), 4);
        }
    }

    _shouldSleep() {
        return this.config.isNight && this._hint === HINTS.length && this.clock >= this._awakeUntil;
    }

    _sleepStep() {
        if (!this._shouldSleep()) {
            this.mochi.play('morning');
        } else if (this.clock > this._mumbleAt) {
            this._mumbleAt = this.clock + between(...MUMBLE_MINUTES) * 60;
            if (!this._quiet)
                this.mochi.say(pick([...MUMBLES, `mmm… ${new Date().getHours() % 12 || 12} o'clock…`]), 4);
        }
    }

    _schedule(ms) {
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._timer = null;
            if (Main.overview.visible || (Main.layoutManager.primaryMonitor?.inFullscreen ?? true)) {
                // Everything is hidden. GNOME logs in to the overview, so this also saves the greeting for later.
                this._last = GLib.get_monotonic_time();
                this._schedule(PAUSED_MS);
                return GLib.SOURCE_REMOVE;
            }
            this._tick();
            this._schedule(this._pace());
            return GLib.SOURCE_REMOVE;
        });
    }

    _pace() {
        if (!this.mochi.calm || this.show && !this.show.calm)
            return FAST_MS;
        return ['sleep', 'night'].includes(this.mochi.move) ? SLEEP_MS : CALM_MS;
    }

    _tick() {
        const now = GLib.get_monotonic_time();
        const dt = clamp((now - this._last) / 1e6, 0.001, 0.2);
        this._last = now;
        this.clock += dt;
        this.mochi.tick(dt, this.clock);
        if (this.mochi.move === 'night')
            this._sleepStep();
        if (this._hint < HINTS.length)
            this._teach();
        const today = new Date();
        if (today.getDate() !== this._day) {
            this._day = today.getDate();
            this.config.load(); // The New Year hat comes and goes with the date.
        }
        if (today.getFullYear() !== this._year)
            this._celebrate();
        this.show?.tick(dt);
        if (this.show?.done) {
            this.show.destroy();
            this.show = null;
        }
    }
}
