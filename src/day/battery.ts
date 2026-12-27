import Gio from 'gi://Gio';

import {match} from 'ts-pattern';

import {attempt, report} from '../core/errors.js';

const CHARGING = 1, DISCHARGING = 2;
const LOW = 15; // percent

export type BatteryEvent = 'low' | 'plugged';

export interface BatteryState {
    present: boolean;
    state: number | undefined;
    percent: number;
}

// Calls onEvent with 'low' or 'plugged'. Does nothing on a computer without a battery.
export class Battery {
    _cancel = new Gio.Cancellable();
    _proxy: Gio.DBusProxy | null = null;
    _handler = 0;

    constructor(onEvent: (event: BatteryEvent) => void) {
        Gio.DBusProxy.new_for_bus(
            Gio.BusType.SYSTEM, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null, 'org.freedesktop.UPower',
            '/org/freedesktop/UPower/devices/DisplayDevice', 'org.freedesktop.UPower.Device', this._cancel,
            (_source: unknown, result: Gio.AsyncResult) =>
                match(attempt(() => Gio.DBusProxy.new_for_bus_finish(result), reason => ({kind: 'no-battery', reason})))
                    .with({kind: 'ok'}, ({value}) => this._watch(value, onEvent))
                    .with({kind: 'error'}, ({error}) => report(error))
                    .exhaustive());
    }

    _watch(proxy: Gio.DBusProxy, onEvent: (event: BatteryEvent) => void): void {
        this._proxy = proxy;
        let last = readBattery(proxy);
        this._handler = proxy.connect('g-properties-changed', () => {
            const now = readBattery(proxy);
            const event = batteryEvent(last, now);
            last = now;
            if (event)
                onEvent(event);
        });
    }

    destroy(): void {
        this._cancel.cancel();
        if (this._handler)
            this._proxy?.disconnect(this._handler);
        this._proxy = null;
    }
}

function readBattery(proxy: Gio.DBusProxy): BatteryState {
    const get = <T>(name: string) => proxy.get_cached_property(name)?.deepUnpack() as T | undefined;
    return {present: get<boolean>('IsPresent') ?? false, state: get<number>('State'), percent: get<number>('Percentage') ?? 100};
}

export function batteryEvent(before: BatteryState, now: BatteryState): BatteryEvent | null {
    if (!now.present)
        return null;
    if (before.state === DISCHARGING && now.state === CHARGING)
        return 'plugged';
    if (now.state === DISCHARGING && now.percent <= LOW && (before.percent > LOW || before.state !== DISCHARGING))
        return 'low';
    return null;
}
