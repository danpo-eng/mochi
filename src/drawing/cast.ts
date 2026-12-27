// The bodies of Mochi and the friends.
import Cairo from 'cairo';

import {match} from 'ts-pattern';

import {lerp} from '../core/math.js';
import type {Eyes, Point, Pose, Who} from '../core/types.js';
import {paint, BODY, GOLD, INK, LIGHT, MOUTH, PINK, RED, SHADE, TAU, WHITE, at, box, cr, ell, faded, fill, heart, line, oval, rect, star, stroke} from './canvas.js';

const {sin, cos, abs, min, max, round, PI} = Math;

const eyeKind = (p: Pose): Eyes => p.eyes === 'open' && p.blink ? 'shut' : p.eyes;

function roundEye(x: number, y: number, s: number, p: Pose, w: number, h: number): void {
    const X = x + p.lx * 2.6 * s, Y = y + p.ly * 2.4 * s;
    ell(X, Y, 5.8 * s * w, 7.6 * s * h, INK);
    ell(X - 1.8 * s, Y - 2.9 * s * h, 2.2 * s * w, 2.5 * s * h, WHITE);
    ell(X + 2 * s, Y + 2.8 * s * h, 1.1 * s, 1.2 * s, WHITE);
}

function eye(x: number, y: number, s: number, p: Pose, side: number): void {
    match(eyeKind(p))
        .with('open', () => roundEye(x, y, s, p, 1, 1))
        .with('wide', () => roundEye(x, y, s, p, 1.2, 1.2))
        .with('angry', () => {
            roundEye(x, y, s, p, 1, 0.8);
            line(6, BODY, x + side * 10, y - 12, x - side * 7, y - 6);
            line(3.6, INK, x + side * 9, y - 11, x - side * 8, y - 4.5);
        })
        .with('happy', () => line(3 * s, INK, x - 6 * s, y + 2 * s, x, y - 8 * s, x + 6 * s, y + 2 * s))
        .with('shut', () => line(2.8 * s, INK, x - 6 * s, y, x, y + 6 * s, x + 6 * s, y))
        .with('heart', () => heart(x, y, 8 * s, RED))
        .with('star', () => star(x, y, 8.5 * s, GOLD))
        .with('dizzy', () => {
            cr.newPath();
            for (let a = 0; a < 14; a += 0.4)
                cr.lineTo(x + cos(a * side + p.t * 6) * a * 0.55 * s, y + sin(a * side + p.t * 6) * a * 0.55 * s);
            stroke(2 * s, INK);
        })
        .exhaustive();
}

function mouth(x: number, y: number, s: number, p: Pose): void {
    x += p.lx * 1.6 * s;
    y += p.ly * 1.2 * s;
    match(p.mouth)
        .with('open', () => {
            cr.newPath();
            cr.moveTo(x - 6 * s, y - s);
            cr.lineTo(x + 6 * s, y - s);
            cr.curveTo(x + 6 * s, y + 9 * s, x - 6 * s, y + 9 * s, x - 6 * s, y - s);
            fill(MOUTH);
            ell(x, y + 3.9 * s, 3.2 * s, 1.8 * s, PINK);
        })
        .with('o', () => ell(x, y + 1.5 * s, 2.6 * s, 3.2 * s, MOUTH))
        .with('yawn', () => {
            ell(x, y + 3 * s, 5 * s, 6.5 * s, MOUTH);
            ell(x, y + 6 * s, 3 * s, 2.4 * s, PINK);
        })
        .with('chew', () => ell(x, y + s, (3.5 + sin(p.t * 22)) * s, (2.2 + sin(p.t * 22 + 2)) * s, MOUTH))
        .with('frown', () => line(2.4 * s, INK, x - 5 * s, y + 4 * s, x, y - 3 * s, x + 5 * s, y + 4 * s))
        .with('smile', () => {
            line(2 * s, INK, x - 5 * s, y - s, x - 3 * s, y + 4 * s, x, y);
            line(2 * s, INK, x, y, x + 3 * s, y + 4 * s, x + 5 * s, y - s);
        })
        .exhaustive();
}

function cheeks(x: number, y: number, s: number, p: Pose): void {
    const angry = p.eyes === 'angry';
    const r = angry ? 1.3 : 1;
    faded(p.blush, () => {
        for (const d of [-1, 1])
            ell(x * d + p.lx, y, 6 * s * r, 3.8 * s * r, angry ? RED : PINK);
    });
}

// Lift 0 rests at the side, 1 points up.
function hand(d: number, x: number, y: number, length: number, lift: number): Point {
    const th = lerp(0.95, -1.25, lift);
    return [x * d + cos(th) * length * d, y + sin(th) * length];
}

const lifted = (p: Pose, i: number): number => p.step === null ? 0 : max(0, sin(p.step + (i % 2) * PI)) * 6;

// Feet pointing at the viewer, with toe pads. feet lists where they are.
export function soles(feet: number[], p: Pose, s = 1): void {
    for (const x of feet) {
        const d = Math.sign(x);
        at(x, -7 * s, d * 0.18 + sin(p.kick + d) * 0.16, s, () => {
            ell(0, 0, 11, 9, SHADE);
            ell(0, -0.8, 10, 8, BODY);
            ell(0, 1.5, 4.2, 3.2, PINK);
            for (const q of [-4.6, 0, 4.6])
                ell(q, -4 + abs(q) * 0.22, 1.7, 1.7, PINK);
        });
    }
}

// Fills the current path with the body colour, lit from the top left.
function shaded(cx: number, cy: number, rx: number, ry: number): void {
    paint(SHADE);
    cr.fillPreserve();
    cr.save();
    cr.clip();
    ell(cx - 3, cy - 7, rx, ry, BODY);
    faded(0.75, () => ell(cx - rx * 0.42, cy - ry * 0.72, rx * 0.3, ry * 0.13, LIGHT, -0.35));
    cr.restore();
}

// Where hats and props go: hands, top of the head, mouth height, hat width.
export interface Anchors {
    L: Point;
    R: Point;
    top: number;
    my: number;
    hat: number;
    feet: number[];
}

export const CAST: Record<Who, (p: Pose) => Anchors> = {
    mochi(p) {
        if (!p.sit) {
            [-19, 19].forEach((x, i) => {
                // A lifted foot swings forward, the other one slides back.
                const swing = p.step === null ? 0 : -cos(p.step + i * PI) * 5 * p.stride;
                box(x + swing - 10.5, -20 - lifted(p, i), 21, 20 + p.dangle * 4, 9.5, SHADE);
            });
        }
        const L = hand(-1, 43, -40, 17 * p.reach, p.aL), R = hand(1, 43, -40, 17 * p.reach, p.aR);
        line(13, SHADE, -42, -40, ...L);
        line(13, SHADE, 42, -40, ...R);
        cr.newPath();
        cr.moveTo(-38, -10);
        cr.curveTo(-54, -11, -51, -40, -47, -56);
        cr.curveTo(-41, -84, -22, -89, 0, -89);
        cr.curveTo(22, -89, 41, -84, 47, -56);
        cr.curveTo(51, -40, 54, -11, 38, -10);
        cr.curveTo(13, -7.3, -13, -7.3, -38, -10);
        cr.closePath();
        shaded(0, -49, 53, 43);
        line(11, BODY, (-43 + L[0]) / 2, (-40 + L[1]) / 2, ...L);
        line(11, BODY, (43 + R[0]) / 2, (-40 + R[1]) / 2, ...R);
        cheeks(29, -40, 1.05, p);
        eye(-17, -51, 1.1, p, -1);
        eye(17, -51, 1.1, p, 1);
        mouth(0, -42, 1.05, p);
        return {L, R, top: -88, my: -40, hat: 1, feet: [-21, 21]};
    },
    sunny(p) {
        if (!p.sit) {
            [-13, 13].forEach((x, i) => {
                const y = -4 - lifted(p, i) + p.dangle * 4;
                line(9, SHADE, x, -24, x, y - 1);
                ell(x + 1, y, 8, 4.5, SHADE);
            });
        }
        const cy = -54;
        for (const [c, d] of [[SHADE, 2.5], [BODY, 0]] as [string, number][]) {
            for (let i = 0; i < 12; i++) {
                const a = i / 12 * TAU + PI / 12 + sin(p.t * 1.3) * 0.05;
                const q = (p.eyes === 'shut' ? 35 : 41) + (i % 2) * 4 + sin(p.t * 4 + i * 2.1) * 2;
                line(14, c, cos(a) * 22, cy + sin(a) * 22 + d, cos(a) * q, cy + sin(a) * q + d);
            }
        }
        ell(0, cy, 33, 32, '#ee9674');
        faded(0.8, () => ell(-13, cy - 23, 9, 4, '#f9bfa4', -0.45));
        const L = hand(-1, 29, -44, 25 * p.reach, p.aL), R = hand(1, 29, -44, 25 * p.reach, p.aR);
        line(10, SHADE, -29, -44, ...L);
        line(10, SHADE, 29, -44, ...R);
        cheeks(22, cy + 8, 0.95, p);
        eye(-13, cy - 2, 1, p, -1);
        eye(13, cy - 2, 1, p, 1);
        mouth(0, cy + 7, 0.95, p);
        return {L, R, top: -90, my: cy + 9, hat: 0.85, feet: [-16, 16]};
    },
    pinch(p) {
        for (const d of [-1, 1]) {
            [14, 26, 37].forEach((x, i) => {
                const y = p.sit ? -10 : -4 - lifted(p, i + (d > 0 ? 1 : 0)) + p.dangle * 4;
                line(8, SHADE, x * d, -22, (x + 7) * d, -18, (x + (p.sit ? 13 : 6)) * d, y);
            });
        }
        const L = hand(-1, 42, -40, 25 * p.reach, p.aL), R = hand(1, 42, -40, 25 * p.reach, p.aR);
        line(9, SHADE, -40, -40, ...L);
        line(9, SHADE, 40, -40, ...R);
        for (const d of [-1, 1])
            line(17, BODY, 17 * d, -52, 18 * d, -70);
        oval(0, -39, 48, 29);
        shaded(0, -40, 48, 28);
        for (const [h, d, lift] of [[L, -1, p.aL], [R, 1, p.aR]] as [Point, number, number][]) {
            const up = lerp(0.3, -1.35, lift), a = d < 0 ? PI - up : up;
            const gap = 0.28 + abs(sin(p.t * (p.step === null ? 2 : 9))) * 0.35;
            cr.newPath();
            cr.moveTo(h[0] - cos(a) * 3, h[1] - sin(a) * 3);
            cr.arc(h[0], h[1], 14.5, a + gap, a - gap + TAU);
            cr.closePath();
            fill(BODY);
            ell(h[0] - 4, h[1] - 7, 4, 2.2, LIGHT, -0.4);
        }
        for (const d of [-1, 1]) {
            ell(18 * d, -71, 12.5, 13, BODY);
            eye(18 * d, -71, 1.12, p, d);
        }
        cheeks(27, -40, 1.1, p);
        mouth(0, -43, 1.2, p);
        return {L, R, top: -97, my: -40, hat: 1, feet: []};
    },
    pixel(p) {
        const u = 5, r = (c: string, x: number, y: number, w: number, h: number) => rect(x * u, y * u, w * u, h * u, c);
        const snap = (v: number) => round(v / 2.5) * 2.5;
        cr.setAntialias(Cairo.Antialias.NONE);
        if (!p.sit)
            [-7, -4, 2, 5].forEach((x, i) => r(SHADE, x, -4, 2, 4 - (lifted(p, i) > 2 ? 1 : 0) + (p.dangle ? 1 : 0)));
        const snapped = ([x, y]: Point): Point => [snap(x), snap(y)];
        const L = snapped(hand(-1, 43, -40, 14 * p.reach, p.aL));
        const R = snapped(hand(1, 43, -40, 14 * p.reach, p.aR));
        for (const [h, d] of [[L, -1], [R, 1]] as [Point, number][]) {
            const x = min(d * 40, h[0] - u), end = max(d * 40, h[0] + u);
            const y = min(h[1] - u, -42.5), low = max(h[1] + u, -32.5);
            rect(x, -42.5, end - x, 10, BODY);
            rect(h[0] - u, y, 10, low - y, BODY);
        }
        r(BODY, -8, -15, 16, 11);
        r(BODY, -7, -16, 14, 1);
        r(LIGHT, -7, -16, 8, 1);
        r(LIGHT, -8, -15, 1, 3);
        r(SHADE, -8, -5, 16, 1);
        r(SHADE, 7, -14, 1, 9);
        const kind = eyeKind(p);
        const art = PIXEL_EYES[kind] ?? PIXEL_EYES.open;
        const s = kind === 'heart' || kind === 'star' ? 1 : 0.75;
        const ox = round(p.lx * 2) * 0.375, oy = round(p.ly * 2) * 0.375;
        for (const e of [-4, 4]) {
            art.forEach((row, j) => [...row].forEach((c, i) => {
                if (PIXEL_COLORS[c])
                    r(PIXEL_COLORS[c], e - row.length * s / 2 + i * s + ox, -10.5 - art.length * s / 2 + j * s + oy, s, s);
            }));
        }
        r(PINK, -7, -8, 2, 1);
        r(PINK, 5, -8, 2, 1);
        const hole = (w: number, h: number) => r(MOUTH, -w / 2 + ox, -8.5, w, h);
        match(p.mouth)
            .with('smile', () => {
                r(INK, -1.5 + ox, -8.5, 0.75, 0.75);
                r(INK, 0.75 + ox, -8.5, 0.75, 0.75);
                r(INK, -0.75 + ox, -7.75, 1.5, 0.75);
            })
            .with('open', 'yawn', () => hole(3, 2))
            .with('chew', () => hole(1.5, 1 + (sin(p.t * 22) > 0 ? 0.5 : 0)))
            .with('o', 'frown', () => hole(1.5, 2))
            .exhaustive();
        cr.setAntialias(Cairo.Antialias.DEFAULT);
        return {L, R, top: -80, my: -39, hat: 0.95, feet: [-20, 20]};
    },
};

const PIXEL_COLORS: Record<string, string> = {'#': INK, o: WHITE, h: RED, y: GOLD};

const PIXEL_EYES: Partial<Record<Eyes, string[]>> & {open: string[]} = {
    open: ['.##.', '#o##', '####', '####', '.##.'],
    shut: ['....', '....', '....', '#..#', '.##.'],
    happy: ['....', '.##.', '#..#', '....', '....'],
    heart: ['h.h', 'hhh', '.h.'],
    star: ['.y.', 'yyy', 'y.y'],
    dizzy: ['#..#', '.##.', '.##.', '#..#'],
};
