import Cairo from 'cairo';
import {COOKIE_PROP} from '../acts/feelings/feelings.js';
import {BALLOON_PROP} from '../acts/pester/pester.js';
import {drawRocket, throughWindow} from '../acts/rocket/drawing.js';
import {BALL_PROP} from '../acts/sit/ball.js';
import {CARVING_PROP} from '../acts/sit/carving.js';
import {SLEEP_PROP, bedBack, bedFront} from '../acts/sleep/bed.js';
import {TRICK_PROPS, drawRainbow} from '../acts/tricks/props.js';
import {SKATE_PROP} from '../acts/walk/walk.js';
import type {DrawnParticle, Pose, Prop, Who} from '../core/types.js';
import {dress, mochiTones} from '../looks/looks.js';
import {ABOVE, CORAL, HALF, begin, cr, ell, faded, finish, useTones} from './canvas.js';
import type {Anchors} from './cast.js';
import {CAST, soles} from './cast.js';

import {PARTICLES} from './particles.js';

const {abs, min, max, PI} = Math;

export type DrawProp = (a: Anchors, p: Pose) => void;

const PROPS: Record<Prop, DrawProp> = {
    ...BALL_PROP, ...CARVING_PROP, ...COOKIE_PROP, ...SLEEP_PROP, ...BALLOON_PROP, ...SKATE_PROP, ...TRICK_PROPS,
};

function drawBody(who: Who, p: Pose): void {
    cr.save();
    cr.translate(p.x, -p.lift);
    cr.scale(p.grow, p.grow);
    // Hanging is upside down, swinging from the feet. Otherwise the body turns around its middle.
    cr.translate(0, p.hang ? -90 : -45);
    cr.rotate(p.hang ? PI + p.rot : p.rot);
    cr.translate(0, p.hang ? 0 : 45);
    cr.scale(p.sx, p.sy);
    cr.save();
    cr.translate(0, p.sit ? 9 : 0);
    const anchors = CAST[who](p);
    if (p.prop !== 'sleep')
        dress(who, anchors, p.t);
    cr.restore();
    if (p.sit)
        soles(anchors.feet, p);
    cr.translate(0, p.sit ? 9 : 0);
    if (p.prop)
        PROPS[p.prop](anchors, p);
    cr.restore();
}

export function drawCharacter(
    context: Cairo.Context, width: number, who: Who, p: Pose, particles: DrawnParticle[],
): void {
    begin(context, width, HALF, ABOVE);
    useTones(who === 'mochi' ? mochiTones : CORAL);
    if (p.shadow > 0)
        faded(0.16, () => ell(p.x, 1, 44 * p.grow, 5, '#000000'));
    if (p.rainbow)
        drawRainbow(p);
    if (p.bed)
        bedBack(p);
    cr.save();
    cr.translate(0, -60);
    cr.rotate(p.tilt);
    cr.translate(0, 60);
    if (p.rocket)
        drawRocket(p);
    p.aboard ? throughWindow(() => drawBody(who, p)) : drawBody(who, p);
    cr.restore();
    if (p.bed)
        bedFront(p);
    for (const q of particles) {
        // Fade near the canvas edge, so nothing is cut off in a hard line.
        const edge = min(1, max(0, (HALF - 6 - abs(q.x)) / 16), max(0, (q.y + ABOVE - 8) / 16));
        faded(min(1, (q.life - q.t) * 2.5) * edge, () => PARTICLES[q.kind](q));
    }
    finish();
}
