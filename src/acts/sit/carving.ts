// Carving a little figure out of wood, and showing it to you.
import {P, match} from 'ts-pattern';

import {ease, lerp, pick} from '../../core/math.js';
import type {Figure, Move, Pose} from '../../core/types.js';
import {BODY, SHADE, at, box, cr, ell, heart, line, poly, star} from '../../drawing/canvas.js';
import type {DrawProp} from '../../drawing/draw.js';

const {sin, abs, min} = Math;

const CARVE_SECONDS = 16, SHOW_SECONDS = 6;
const CHIP = '#f2d3a0';

const LINES: Record<Figure, string> = {
    heart: 'I made you a heart!',
    star: 'Look! A star, for you!',
    cat: 'It\'s a cat! …I think.',
    mochi: 'It\'s me! But wooden!',
};

function carve(p: Pose, t: number): void {
    p.made = min(1, t / CARVE_SECONDS);
    // The arms tuck in, because the paws are busy in the lap.
    p.aL = p.aR = 0;
    p.reach = 0.3;
    p.lx = 0;
    p.ly = 0.9;
    p.rot = sin(t * 1.1) * 0.03;
    // Sticks to it, with a pause now and then to look at it from the side.
    p.mouth = t % 5 > 4 ? 'o' : 'smile';
    p.rot += ease(t % 5 - 4) * 0.1;
}

function show(p: Pose, t: number): void {
    p.made = 1;
    p.aL = 0.3;
    p.aR = 0.55 + ease(t * 2) * 0.4;
    p.rot = sin(t * 3) * 0.05;
    p.kick = sin(t * 6) * 2;
    p.eyes = t > 0.5 ? 'happy' : 'star';
    p.mouth = 'open';
    p.blush = 1;
}

export const CARVING: Record<'carve', Move> = {
    carve: {
        time: [CARVE_SECONDS + SHOW_SECONDS, CARVE_SECONDS + SHOW_SECONDS], calm: true,
        start(b) {
            b.figure = pick(Object.keys(LINES) as Figure[]);
        },
        pose(p, t, _k, b) {
            p.sit = true;
            p.prop = 'carving';
            p.figure = b.figure;
            match(t)
                .with(P.number.lt(CARVE_SECONDS), () => carve(p, t))
                .otherwise(() => show(p, t - CARVE_SECONDS));
        },
        tick(b, t) {
            if (t < CARVE_SECONDS && b.every(0.45))
                b.puff('dot', 8, -26, 20 + abs(sin(t * 7)) * 30, -35, {c: CHIP, g: 190, s: 2, life: 0.8});
            if (t > CARVE_SECONDS + 0.4)
                b.once(() => b.say(LINES[b.figure], 4));
        },
    },
};

// Little wooden figures, about 26 high and standing on y = 0. Each is drawn twice: first a bit
// bigger in dark wood, which leaves an outline around the light one.
const DARK_WOOD = '#7a4a26', LIGHT_WOOD = '#f2d3a0';

const SHAPES: Record<Figure, (c: string, more: number) => void> = {
    heart: (c, more) => heart(0, -13, 13 + more, c),
    star: (c, more) => star(0, -13, 15 + more * 1.6, c),
    cat(c, more) {
        line(3 + more * 2, c, 8, -4, 16, -5, 13, -14);
        ell(0, -8, 9 + more, 8.5 + more, c);
        ell(0, -19, 8 + more, 7 + more, c);
        for (const d of [-1, 1])
            poly(c, [(7.5 + more) * d, -19], [(6.5 + more) * d, -30 - more], [(1 - more) * d, -24 - more]);
    },
    mochi(c, more) {
        for (const d of [-1, 1])
            box(5 * d - 3 - more, -5, 6 + more * 2, 5 + more, 2, c);
        ell(0, -13, 13.5 + more, 11 + more, c);
    },
};

const FACES: Partial<Record<Figure, number>> = {cat: -19, mochi: -14};

function woodenFigure(figure: Figure): void {
    SHAPES[figure](DARK_WOOD, 1.6);
    SHAPES[figure](LIGHT_WOOD, 0);
    const face = FACES[figure];
    if (face === undefined)
        return;
    for (const d of [-1, 1])
        ell(4 * d, face, 1.4, 1.9, DARK_WOOD);
    line(1.3, DARK_WOOD, -2, face + 3.5, 0, face + 5.5, 2, face + 3.5);
}

// The figure appears from the top, and what is not carved yet is still a block.
function carved(figure: Figure, made: number): void {
    const edge = lerp(-34, 0, made);
    cr.save();
    cr.rectangle(-24, -40, 48, edge + (edge < -2 ? 40 : 43));
    cr.clip();
    woodenFigure(figure);
    cr.restore();
    if (edge > -2)
        return;
    box(-16.6, edge - 1.6, 33.2, 3.2 - edge, min(4, -edge / 2), DARK_WOOD);
    box(-15, edge, 30, -edge, min(3, -edge / 2), LIGHT_WOOD);
    line(1.2, '#d9ab6c', -10, edge * 0.35, 9, edge * 0.3);
    line(1.2, '#d9ab6c', -8, edge * 0.7, 11, edge * 0.65);
}

export const CARVING_PROP: Record<'carving', DrawProp> = {
    carving(a, p) {
        if (!p.figure)
            return;
        const {figure, made} = p;
        // In the lap while working on it, then held up high for you to see.
        if (made === 1)
            return at(a.R[0], a.R[1] - 3, 0, 1.4, () => carved(figure, 1));
        const lap = a.my + 41, top = lap + lerp(-34, -10, made), stroke = sin(p.at * 9) * 4;
        at(0, lap, 0, 1, () => carved(figure, made));
        line(4.5, DARK_WOOD, 27 + stroke, top + 3, 19 + stroke, top + 1);
        line(3, '#cfd6e4', 19 + stroke, top + 1, 9 + stroke, top);
        for (const x of [-19, 29 + stroke]) {
            ell(x, x < 0 ? lap - 13 : top + 4, 8, 7, SHADE);
            ell(x, x < 0 ? lap - 13.8 : top + 3.2, 7, 6, BODY);
        }
    },
};
