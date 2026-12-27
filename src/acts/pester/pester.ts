// Hovering near your pointer with a balloon, wanting attention. Mochi also travels with it.
import type {Move, Pose} from '../../core/types.js';
import {RED, WHITE, ell, line, poly} from '../../drawing/canvas.js';
import type {DrawProp} from '../../drawing/draw.js';

const {sin} = Math;

function floatAlong(p: Pose, t: number): void {
    p.aR = 0.98;
    p.dangle = 1;
    p.rot = sin(t * 1.8) * 0.1;
    p.mouth = 'open';
    p.prop = 'balloon';
}

export const PESTER: Record<'float' | 'pester', Move> = {
    float: {
        time: [60, 60], motion: 'float',
        pose: floatAlong,
    },
    pester: {
        time: [11, 14], motion: 'pester',
        pose(p, t) {
            floatAlong(p, t);
            p.y = sin(t * 3) * 5;
            p.mouth = t % 1.2 < 0.6 ? 'open' : 'smile';
            p.aL = 0.5 + sin(t * 14) * 0.25;
        },
    },
};

export const BALLOON_PROP: Record<'balloon', DrawProp> = {
    balloon(a, p) {
        const [x, y] = a.R, X = x + 4 + sin(p.t * 2) * 4;
        line(1.6, WHITE, x, y, x - 5, y - 20, X, y - 34);
        poly(RED, [X - 4, y - 30], [X, y - 35], [X + 4, y - 30]);
        ell(X, y - 55, 18, 22, RED);
        ell(X - 6, y - 63, 4, 6, '#ff96a8', 0.4);
    },
};
