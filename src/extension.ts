import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import {match} from 'ts-pattern';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Character, bounds, greeting} from './character.js';
import {Battery} from './battery.js';
import type {BatteryEvent} from './battery.js';
import {Config} from './config.js';
import {TRICKS, between, clamp, isTrick, pick} from './moves.js';
import {Camp, Visit} from './shows.js';
import {CAMP_MINUTES, HABITS, PESTER_MINUTES, PHRASES, VISIT_MINUTES} from './settings.js';
import type {EventName, Trick} from './types.js';

const FAST_MS = 33;
const CALM_MS = 100;
const SLEEP_MS = 150;
const PAUSED_MS = 500;
const MUMBLE_MINUTES: [number, number] = [3, 8];
const MUMBLES = ['mmm… cookies…', 'five more minutes…', 'no, YOU are squishy…', 'wait for me, Pinch…', 'so many marshmallows…'];
const HINTS = ['I\'m Mochi! Tap me!', 'Hehe! Now pick me up and throw me!'];
const HINT_SECONDS = 12;
const HINT_LIMIT = 50; // seconds, then Mochi stops teaching
// Dancing is half as likely as any other trick.
const OFTEN = [...TRICKS, ...TRICKS.filter(k => k !== 'dance')];
const EVENTS: Record<EventName, [number, number]> = {pester: PESTER_MINUTES, visit: VISIT_MINUTES, camp: CAMP_MINUTES};
const EVENT_NAMES: EventName[] = ['pester', 'visit', 'camp'];

function weighted<K extends string>(table: Record<K, number>): K {
    const entries = Object.entries(table) as [K, number][];
    let roll = Math.random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [key, weight] of entries) {
        roll -= weight;
        if (roll < 0)
            return key;
    }
    return entries[0][0];
}

function pointerIsFree(): boolean {
    const [px, py, mods] = global.get_pointer();
    const {edgeLeft, edgeRight, y, floor} = bounds();
    return !(mods & Clutter.ModifierType.BUTTON1_MASK) &&
        px >= edgeLeft && px < edgeRight && py >= y && py < floor;
}

export default class MochiExtension extends Extension {
    // What only exists while Mochi is on the desktop.
    declare mochi: Character;
    declare config: Config;
    declare battery: Battery;
    declare _notifications: Gio.Settings;
    clock = 0;
    show: Visit | Camp | null = null;
    due: Record<EventName, number> = {pester: 0, visit: 0, camp: 0};
    _hint = 0;
    _hintAt = 0;
    _year = 0;
    _day = 0;
    _last = 0;
    _mumbleAt = 0;
    _timer: number | null = null;
    _lastTrick: Trick | null = null;

    override enable(): void {
        this.clock = 0;
        this.show = null;
        EVENT_NAMES.forEach(name => this._plan(name));
        const {left, right} = bounds();
        this.mochi = new Character('mochi', (left + right) / 2, () => this._choose());
        this.config = new Config(() => this.mochi.canvas.queue_repaint(), wish => this._grant(wish));
        this.mochi.onTouch = () => {
            if (this._hint === 0)
                this._nextHint(3);
        };
        this.mochi.onDrop = () => {
            if (this._hint === 1)
                this._nextHint(4);
        };
        this._hint = this.config.isNew ? 0 : HINTS.length;
        this._hintAt = 5;
        this._year = new Date().getFullYear();
        this._day = new Date().getDate();
        this._notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this.battery = new Battery(event => this._feel(event));
        this.mochi.onAsk = () => {
            if (!this.show)
                this.trick();
        };
        // When GNOME shuts down it destroys Mochi without calling disable().
        this.mochi.canvas.connect('destroy', () => this._stop());
        this.mochi.play('wave');
        this.mochi.say(greeting(), 4);
        this._last = GLib.get_monotonic_time();
        this._tick();
        this._schedule(FAST_MS);
    }

    override disable(): void {
        this._stop();
        this.battery.destroy();
        this.config.destroy();
        this.show?.destroy();
        this.show = null;
        this.mochi.destroy();
        // GNOME wants extensions to let go of everything when they are turned off.
        const gone = null as never;
        this.battery = this._notifications = this.config = this.mochi = gone;
    }

    _stop(): void {
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = null;
    }

    start(name: EventName): void {
        match(name)
            .with('pester', () => this.mochi.pester())
            .with('camp', () => {
                this.show = new Camp(this.mochi);
            })
            .with('visit', () => {
                this.show = new Visit(this.mochi);
            })
            .exhaustive();
    }

    trick(name: Trick = pick(OFTEN.filter(k => k !== this._lastTrick))): void {
        this._lastTrick = name;
        this.mochi.trick(name);
    }

    _nextHint(wait: number): void {
        this._hint++;
        this._hintAt = this.clock + wait;
        if (this._hint === HINTS.length)
            this.config.remember();
    }

    _teach(): void {
        const giveUp = this.clock > HINT_LIMIT;
        match({giveUp, ready: this.clock > this._hintAt && this.mochi.canAct})
            .with({giveUp: true}, () => {
                this._hint = HINTS.length;
                this.config.remember();
            })
            .with({ready: true}, () => {
                this._hintAt = this.clock + HINT_SECONDS;
                this.mochi.say(HINTS[this._hint], 3.5);
            })
            .otherwise(() => {});
    }

    // Do Not Disturb also counts for Mochi: no pestering, no visitors, no small talk.
    get _quiet(): boolean {
        return !this._notifications.get_boolean('show-banners');
    }

    _feel(battery: BatteryEvent): void {
        if (this.show || this._quiet || this.mochi.angry || !this.mochi.canAct || this.mochi.move === 'night')
            return;
        match(battery)
            .with('plugged', () => {
                this.mochi.play('pet');
                this.mochi.say(pick(['Mmm, electricity!', 'Yum! Thank you!']), 3);
            })
            .with('low', () => {
                this.mochi.play('sit');
                this.mochi.say('My battery is low… can you plug us in?', 6);
            })
            .exhaustive();
    }

    _celebrate(): void {
        this._year = new Date().getFullYear();
        if (this.show || this._quiet || !this.mochi.canAct)
            return;
        this.trick('party');
        this.mochi.cheer = `Happy ${this._year}!`;
    }

    // Asked for from the terminal.
    _grant(wish: string): void {
        if (this.show || this.mochi.angry || !this.mochi.canAct)
            return this.mochi.say(this.mochi.angry ? 'Hmph. Cookie first.' : 'One moment!', 2);
        this.mochi.onTouch?.();
        match(wish)
            .with('friends', () => this.start('visit'))
            .with('camp', () => this.start('camp'))
            .with('fly', () => this.mochi.flyAround())
            .when(isTrick, trick => this.trick(trick))
            .otherwise(() => {}); // The mochi command only passes on what it knows.
    }

    _plan(name: EventName): void {
        this.due[name] = this.clock + between(...EVENTS[name]) * 60;
    }

    _choose(): void {
        if (this.show)
            return this.show.assign(this.mochi);
        if (this._shouldSleep()) {
            this._mumbleAt = this.clock + between(...MUMBLE_MINUTES) * 60;
            return this.mochi.play('bedtime');
        }
        if (this._hint < HINTS.length)
            return this.mochi.play('idle');
        const quiet = this._quiet;
        // Friends can come at any time, but pestering needs a pointer nearby.
        const event = EVENT_NAMES.find(name =>
            this.clock > this.due[name] && (name !== 'pester' || pointerIsFree()));
        if (event && !quiet) {
            this._plan(event);
            return this.start(event);
        }
        const {left, right} = bounds();
        match({habit: weighted(HABITS), quiet})
            .with({habit: 'walk'}, () => this.mochi.goTo(between(left, right)))
            .with({habit: 'fly', quiet: false}, () => this.mochi.flyAround())
            .with({habit: 'trick', quiet: false}, () => this.trick())
            .with({habit: 'fly'}, {habit: 'trick'}, () => this.mochi.play('sit'))
            .with({habit: 'nap'}, () => this.mochi.play('nap'))
            .with({habit: 'sit'}, {habit: 'idle'}, ({habit}) => {
                this.mochi.play(habit);
                if (!quiet && Math.random() < 0.15)
                    this.mochi.say(pick(PHRASES), 4);
            })
            .exhaustive();
    }

    _shouldSleep(): boolean {
        return this.config.isNight && this._hint === HINTS.length;
    }

    _sleepStep(): void {
        match({awake: !this._shouldSleep(), mumbles: this.clock > this._mumbleAt})
            .with({awake: true}, () => this.mochi.play('morning'))
            .with({mumbles: true}, () => {
                this._mumbleAt = this.clock + between(...MUMBLE_MINUTES) * 60;
                if (!this._quiet)
                    this.mochi.say(pick([...MUMBLES, `mmm… ${new Date().getHours() % 12 || 12} o'clock…`]), 4);
            })
            .otherwise(() => {});
    }

    _schedule(ms: number): void {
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

    _pace(): number {
        if (!this.mochi.calm || this.show && !this.show.calm)
            return FAST_MS;
        return ['sleep', 'night'].includes(this.mochi.move) ? SLEEP_MS : CALM_MS;
    }

    _tick(): void {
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
