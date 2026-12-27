// Where Mochi can be on the screen.
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {BODY_WIDTH} from '../settings.js';

export const S = BODY_WIDTH / 100;

interface Bounds {
    edgeLeft: number;
    edgeRight: number;
    y: number;
    floor: number;
    left: number;
    right: number;
    ceiling: number;
    top: number;
}

// The visible screen, minus the top bar. floor is a y position; ceiling and top are heights above it.
export function bounds(): Bounds {
    const a = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
    return {
        edgeLeft: a.x, edgeRight: a.x + a.width, y: a.y, floor: a.y + a.height,
        left: a.x + 60 * S, right: a.x + a.width - 60 * S,
        ceiling: a.height - 100 * S, top: a.height - 90 * S,
    };
}

// Moving an actor's position makes GNOME recalculate its layout, which costs more than drawing Mochi.
// A translation avoids that. The real position only marks which monitor the actor belongs to.
export function place(actor: Clutter.Actor, x: number, y: number): void {
    const {edgeLeft, y: top} = bounds();
    if (actor.x !== edgeLeft || actor.y !== top)
        actor.set_position(edgeLeft, top);
    const dx = Math.round(x) - edgeLeft, dy = Math.round(y) - top;
    if (actor.translation_x !== dx)
        actor.translation_x = dx;
    if (actor.translation_y !== dy)
        actor.translation_y = dy;
}

// Adds an actor above the windows but below the overview, so it never covers the dock or search there.
export function addToDesktop(actor: Clutter.Actor): void {
    Main.layoutManager.addChrome(actor, {trackFullscreen: true});
    Main.layoutManager.uiGroup.set_child_below_sibling(actor, Main.layoutManager.overviewGroup);
}
