import type {DrawnParticle, ParticleKind} from '../core/types.js';
import {BLUE, WHITE, at, cr, ell, faded, heart, line, oval, rect, star, stroke} from './canvas.js';

const {cos, abs} = Math;

export const PARTICLES: Record<ParticleKind, (q: DrawnParticle) => void> = {
    heart: q => heart(q.x, q.y, q.s, q.c, q.r),
    star: q => star(q.x, q.y, q.s, q.c, q.r + q.t * 2),
    dot: q => ell(q.x, q.y, q.s, q.s, q.c),
    steam: q => ell(q.x, q.y, q.s * (0.6 + q.t), q.s * (0.6 + q.t), '#f2f2f2'),
    note: q => at(q.x, q.y, q.r, 10, () => {
        ell(-0.3, 0.7, 0.42, 0.32, q.c, -0.3);
        line(0.2, q.c, 0.05, 0.65, 0.05, -0.8);
        line(0.25, q.c, 0.05, -0.8, 0.5, -0.7, 0.6, -0.2);
    }),
    z: q => at(q.x, q.y, q.r, q.s, () => {
        for (const [w, c] of [[0.42, WHITE], [0.2, BLUE]] as [number, string][]) {
            cr.newPath();
            [[-0.4, -0.45], [0.4, -0.45], [-0.4, 0.45], [0.4, 0.45]].forEach(([x, y]) => cr.lineTo(x, y));
            stroke(w, c);
        }
    }),
    conf: q => at(q.x, q.y, q.r + q.t * 6, 1, () => {
        const h = q.s * (0.2 + abs(cos(q.t * 9 + q.r * 9)));
        rect(-q.s, -h / 2, q.s * 2, h, q.c);
    }),
    bubble(q) {
        faded(0.25, () => ell(q.x, q.y, q.s, q.s, '#bfe5f8'));
        oval(q.x, q.y, q.s, q.s);
        stroke(1.4, WHITE);
        ell(q.x - q.s * 0.35, q.y - q.s * 0.4, q.s * 0.24, q.s * 0.17, WHITE, -0.6);
    },
};
