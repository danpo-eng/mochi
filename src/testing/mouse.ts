import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';

import type {Character} from '../core/character.js';
import {sleep} from './checks.js';
import type {Spot} from './world.js';
import {middleOf} from './world.js';

// A virtual mouse, so nobody's real pointer moves.
export class Mouse {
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
