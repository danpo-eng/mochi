import Gio from 'gi://Gio';

const CHARGING = 1, DISCHARGING = 2;
const LOW = 15; // percent

// Calls onEvent with 'low' or 'plugged'. Does nothing on a computer without a battery.
export class Battery {
    constructor(onEvent) {
        this._cancel = new Gio.Cancellable();
        Gio.DBusProxy.new_for_bus(
            Gio.BusType.SYSTEM, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null, 'org.freedesktop.UPower',
            '/org/freedesktop/UPower/devices/DisplayDevice', 'org.freedesktop.UPower.Device', this._cancel,
            (_source, result) => {
                try {
                    this._proxy = Gio.DBusProxy.new_for_bus_finish(result);
                } catch {
                    return; // No UPower here, or Mochi just left.
                }
                this._last = this._read();
                this._handler = this._proxy.connect('g-properties-changed', () => {
                    const event = batteryEvent(this._last, this._last = this._read());
                    if (event)
                        onEvent(event);
                });
            });
    }

    _read() {
        const get = name => this._proxy.get_cached_property(name)?.deepUnpack();
        return {present: get('IsPresent') ?? false, state: get('State'), percent: get('Percentage') ?? 100};
    }

    destroy() {
        this._cancel.cancel();
        if (this._handler)
            this._proxy.disconnect(this._handler);
        this._proxy = null;
    }
}

export function batteryEvent(before, now) {
    if (!now.present)
        return null;
    if (before.state === DISCHARGING && now.state === CHARGING)
        return 'plugged';
    if (now.state === DISCHARGING && now.percent <= LOW && (before.percent > LOW || before.state !== DISCHARGING))
        return 'low';
    return null;
}
