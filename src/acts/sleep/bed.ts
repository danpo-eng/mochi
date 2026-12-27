import Cairo from 'cairo';
import {lerp} from '../../core/math.js';
import type {Pose} from '../../core/types.js';
import {BLUE, BODY, GOLD, WHITE, WOOD, at, box, cr, ell, faded, fill, star, stroke} from '../../drawing/canvas.js';
import type {Anchors} from '../../drawing/cast.js';
import type {DrawProp} from '../../drawing/draw.js';

const {sin} = Math;

// particles are in units relative to the feet, like everything else here.
// The bed stands on the floor, so it stays down when Mochi hops up.
function placeBed(p: Pose, fn: () => void): void {
    cr.save();
    cr.translate(p.x + (1 - p.bed) * 46, p.y);
    faded(p.bed, fn);
    cr.restore();
}

function back(): void {
    box(-64, -72, 128, 70, 18, WOOD[1]);
    box(-57, -65, 114, 60, 13, WOOD[0]);
    box(-51, -60, 102, 40, 17, '#ece8fb');
    box(-49, -61, 98, 36, 16, WHITE);
    box(-62, -17, 124, 15, 5, '#f3ecdf');
}

function front(p: Pose): void {
    if (p.cover > 0) {
        const top = lerp(-8, -30, p.cover) - sin(p.t * 1.6) * 0.8;
        const edge = (lift: number) => {
            cr.moveTo(-60, top + 7 - lift);
            cr.curveTo(-36, top - 4 - lift, 36, top - 4 - lift, 60, top + 7 - lift);
        };
        cr.newPath();
        edge(0);
        cr.lineTo(62, -4);
        cr.lineTo(-62, -4);
        cr.closePath();
        fill(BLUE);
        if (p.cover > 0.8) {
            for (const [x, y, s] of [[-42, -13, 3.6], [-14, -15, 3], [15, -12, 3.6], [43, -14, 3]])
                star(x, y, s, GOLD);
        }
        cr.newPath();
        edge(0);
        cr.setLineCap(Cairo.LineCap.ROUND);
        stroke(6.5, WHITE);
        if (p.cover > 0.9) {
            for (const x of [-19, 19])
                ell(x, top - 1, 7.5, 5.5, BODY);
        }
    }
    box(-66, -9, 132, 8, 3.5, WOOD[1]);
    for (const x of [-66, 57])
        box(x, -15, 9, 15, 3, WOOD[0]);
}

function nightcap(a: Anchors, t: number): void {
    const sway = sin(t * 2) * 2;
    at(0, a.top + 10, 0, a.hat, () => {
        cr.newPath();
        cr.moveTo(-32, 0);
        cr.curveTo(-28, -30, 14, -38, 44, -16);
        cr.curveTo(52, -8, 54, 0, 54 + sway, 8);
        cr.curveTo(46, -2, 40, -6, 32, 0);
        cr.closePath();
        fill(BLUE);
        star(-6, -14, 5, GOLD, 0.2);
        star(18, -17, 3.6, GOLD, -0.2);
        box(-36, -6, 72, 12, 5.9, WHITE);
        ell(54 + sway, 12, 7, 7, WHITE);
    });
}

export const SLEEP_PROP: Record<'sleep', DrawProp> = {
    sleep(a, p) {
        nightcap(a, p.t);
        const s = 5 + sin(p.t * 1.6) * 3;
        faded(0.7, () => ell(7 + s, a.my + 3, s, s, '#cdeafc'));
        ell(6 + s * 0.7, a.my + 3 - s * 0.4, s * 0.25, s * 0.2, WHITE, -0.6);
    },
};

export const bedBack = (p: Pose): void => placeBed(p, back);
export const bedFront = (p: Pose): void => placeBed(p, () => front(p));
