import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Character, bounds, greeting} from './character.js';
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
        this.mochi.onTouch = () => (this._awakeUntil = this.clock + STAY_UP_MINUTES * 60);
        this.mochi.onAsk = () => this.show || this.trick();
        this.mochi.play('wave');
        this.mochi.say(greeting(), 4);
        this._last = GLib.get_monotonic_time();
        this._tick();
        this._schedule(FAST_MS);
    }

    disable() {
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = null;
        this.config.destroy();
        this.config = null;
        this.show?.destroy();
        this.show = null;
        this.mochi.destroy();
        this.mochi = null;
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
        const event = Object.keys(EVENTS).find(name => this.clock > this.due[name]);
        if (event && pointerIsFree()) {
            this._plan(event);
            return this.start(event);
        }
        const habit = weighted(HABITS);
        const {left, right} = bounds();
        if (habit === 'walk') {
            this.mochi.goTo(between(left, right));
        } else if (habit === 'fly') {
            this.mochi.flyAround();
        } else if (habit === 'trick') {
            this.trick();
        } else {
            this.mochi.play(habit);
            if (habit !== 'yawn' && Math.random() < 0.15)
                this.mochi.say(pick(PHRASES), 4);
        }
    }

    _shouldSleep() {
        return this.config.isNight && this.clock >= this._awakeUntil;
    }

    _sleepStep() {
        if (!this._shouldSleep()) {
            this.mochi.play('morning');
        } else if (this.clock > this._mumbleAt) {
            this._mumbleAt = this.clock + between(...MUMBLE_MINUTES) * 60;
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
        this.show?.tick(dt);
        if (this.show?.done) {
            this.show.destroy();
            this.show = null;
        }
    }
}
