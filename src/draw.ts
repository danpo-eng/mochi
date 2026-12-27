import Cairo from 'cairo';

import {match} from 'ts-pattern';

import {ballAt} from './pastimes.js';
import type {DrawnParticle, Eyes, Figure, Outfit, ParticleKind, Point, Pose, Prop, Who} from './types.js';

// Units: Mochi is about 100 wide and 89 tall, with its feet at (0, 0) and up negative.
export const HALF = 120;
export const ABOVE = 172;
export const BELOW = 14;

const TAU = Math.PI * 2;
const {sin, cos, abs, min, max, floor, round, PI} = Math;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

const INK = '#2e1610';
const CORAL = ['#e07f5e', '#f3a585', '#c4633f'];
export const PINK = '#ff8d8a', RED = '#ee4866', GOLD = '#ffc93c', BLUE = '#4b5fc0';
const WOOD = ['#c98a55', '#a86a3c'];
const MOUTH = '#7a2320', VIOLET = '#8a6be0', CRUMB = '#dda15e', WHITE = '#ffffff';
export const FUN = [RED, GOLD, '#3fa7e0', VIOLET, WHITE];

// Set while something is being drawn. Drawing at any other time is a mistake, and fails.
const NOTHING = null as unknown as Cairo.Context;
let cr = NOTHING;
let alpha = 1;
type Rgb = [r: number, g: number, b: number];
const colors = new Map<string, Rgb>();

// The three body tones of whoever is being drawn. Friends stay coral.
let [BODY, LIGHT, SHADE] = CORAL;
let mochiTones = CORAL;

function rgb(hex: string): Rgb {
    const known = colors.get(hex);
    if (known)
        return known;
    const part = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
    const color: Rgb = [part(1), part(3), part(5)];
    colors.set(hex, color);
    return color;
}
function mix(a: string, b: string, k: number): string {
    const from = rgb(a), to = rgb(b);
    return `#${from.map((v, i) => round(lerp(v, to[i], k) * 255).toString(16).padStart(2, '0')).join('')}`;
}
let mochiOutfit: Outfit = 'none';
const isOutfit = (name: string): name is Outfit => name in WEAR;
export function setMochiOutfit(name: string): void {
    mochiOutfit = isOutfit(name) ? name : 'none';
}
// Null goes back to coral.
export function setMochiColor(hex: string | null): void {
    if (!hex) {
        mochiTones = CORAL;
        return;
    }
    // The face is drawn in dark ink, so a very dark body is made lighter.
    const [r, g, b] = rgb(hex);
    const bright = 0.3 * r + 0.59 * g + 0.11 * b;
    const body = bright < 0.35 ? mix(hex, WHITE, (0.35 - bright) / (1 - bright)) : hex;
    mochiTones = [body, mix(body, WHITE, 0.35), mix(body, '#5a2038', 0.26)];
}
function paint(hex: string): void {
    cr.setSourceRGBA(...rgb(hex), alpha);
}
function fill(c: string): void {
    paint(c);
    cr.fill();
}
function stroke(w: number, c: string): void {
    paint(c);
    cr.setLineWidth(w);
    cr.stroke();
}
function faded(a: number, fn: () => void): void {
    const old = alpha;
    alpha *= a;
    fn();
    alpha = old;
}
function at(x: number, y: number, r: number, s: number, fn: () => void): void {
    cr.save();
    cr.translate(x, y);
    cr.rotate(r);
    cr.scale(s, s);
    fn();
    cr.restore();
}
function oval(x: number, y: number, rx: number, ry: number, r = 0, from = 0, to = TAU): void {
    cr.save();
    cr.translate(x, y);
    cr.rotate(r);
    cr.scale(rx, ry);
    cr.newPath();
    cr.arc(0, 0, 1, from, to);
    cr.restore();
}
function ell(x: number, y: number, rx: number, ry: number, c: string, r = 0): void {
    oval(x, y, rx, ry, r);
    fill(c);
}
function rect(x: number, y: number, w: number, h: number, c: string): void {
    cr.rectangle(x, y, w, h);
    fill(c);
}
function box(x: number, y: number, w: number, h: number, r: number, c: string): void {
    cr.newPath();
    cr.arc(x + r, y + r, r, PI, PI * 1.5);
    cr.arc(x + w - r, y + r, r, PI * 1.5, TAU);
    cr.arc(x + w - r, y + h - r, r, 0, PI / 2);
    cr.arc(x + r, y + h - r, r, PI / 2, PI);
    cr.closePath();
    fill(c);
}
function poly(c: string, ...pts: Point[]): void {
    cr.newPath();
    pts.forEach(([x, y]) => cr.lineTo(x, y));
    cr.closePath();
    fill(c);
}
type Line = [x0: number, y0: number, x1: number, y1: number];
type Curve = [...Line, x2: number, y2: number];
const isCurve = (p: Line | Curve): p is Curve => p.length === 6;

function curveTo([x0, y0, x1, y1, x2, y2]: Curve): void {
    cr.curveTo((x0 + 2 * x1) / 3, (y0 + 2 * y1) / 3, (x2 + 2 * x1) / 3, (y2 + 2 * y1) / 3, x2, y2);
}
// A straight line for two points, a quadratic curve for three.
function line(w: number, c: string, ...p: Line | Curve): void {
    cr.newPath();
    cr.moveTo(p[0], p[1]);
    isCurve(p) ? curveTo(p) : cr.lineTo(p[2], p[3]);
    stroke(w, c);
}
const heart = (x: number, y: number, s: number, c: string, r = 0): void => at(x, y, r, s, () => {
    cr.newPath();
    cr.moveTo(0, 0.9);
    cr.curveTo(-1.5, -0.1, -1, -1.1, -0.45, -1);
    cr.curveTo(-0.15, -0.95, 0, -0.7, 0, -0.5);
    cr.curveTo(0, -0.7, 0.15, -0.95, 0.45, -1);
    cr.curveTo(1, -1.1, 1.5, -0.1, 0, 0.9);
    fill(c);
});
const star = (x: number, y: number, s: number, c: string, r = 0): void => at(x, y, r, s, () =>
    poly(c, ...Array.from({length: 10}, (_, i): Point => {
        const a = i * PI / 5 - PI / 2, q = i % 2 ? 0.48 : 1;
        return [cos(a) * q, sin(a) * q];
    })));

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
function soles(feet: number[], p: Pose, s = 1): void {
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

// Each returns where hats and props go: hands, top of the head, mouth height, hat width.
interface Anchors {
    L: Point;
    R: Point;
    top: number;
    my: number;
    hat: number;
    feet: number[];
}

const CAST: Record<Who, (p: Pose) => Anchors> = {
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

const WEAR: Record<Outfit, (a: Anchors, t: number) => void> = {
    none() {},
    phones(a) {
        const ear = a.top + 36;
        oval(0, ear, 50, 41, 0, PI, TAU);
        stroke(5.5, BLUE);
        for (const d of [-1, 1]) {
            box(49 * d - 6.5, ear - 12, 13, 25, 6.4, BLUE);
            box(49 * d - (d < 0 ? 6.5 : -1.5), ear - 8, 5, 17, 2.4, '#7f92ea');
        }
    },
    party(a, t) {
        at(9, a.top + 5, 0.16, 1, () => {
            poly('#3fa7e0', [-15, 0], [0, 3], [15, 0], [0, -34]);
            line(4, GOLD, -10, -7, 10, -12);
            line(4, GOLD, -5, -19, 5, -22);
            for (let i = 0; i < 7; i++)
                line(3.4, RED, 0, -34, cos(i / 7 * TAU + t) * 6, -34 + sin(i / 7 * TAU + t) * 6);
        });
    },
    beanie(a, t) {
        const y = a.top + 11;
        cr.newPath();
        cr.moveTo(-35, y);
        cr.curveTo(-35, y - 33, 35, y - 33, 35, y);
        cr.closePath();
        fill(BLUE);
        box(-39, y - 7, 78, 13, 6.4, WHITE);
        for (let x = -31; x < 35; x += 9)
            line(1.6, '#c9d4f5', x, y - 3, x, y + 2);
        ell(sin(t * 3) * 1.5, y - 28, 8.5, 8.5, WHITE);
    },
    flower(a) {
        at(-26, a.top + 9, -0.2, 1, () => {
            for (const [r, s, c] of [[7.5, 6.5, WHITE], [7, 3.5, '#ffd9e2']] as [number, number, string][]) {
                for (let i = 0; i < 5; i++)
                    ell(cos(i / 5 * TAU - PI / 2) * r, sin(i / 5 * TAU - PI / 2) * r, s, s, c);
            }
            ell(0, 0, 5, 5, GOLD);
        });
    },
};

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

const COOKIE_BITES = [[10, -6], [-8, -8], [2, 6]];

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

const PROPS: Record<Prop, (a: Anchors, p: Pose) => void> = {
    hug(a, p) {
        const s = (p.grow - 1) * 2;
        if (s > 0.05)
            heart(0, a.my + 20, 17 * s * (1 + sin(p.t * 7) * 0.07), RED);
    },
    ball(a, p) {
        const {side, up} = ballAt(p.at);
        const x = lerp(a.L[0], a.R[0], (side + 1) / 2), y = lerp(a.L[1], a.R[1], (side + 1) / 2) - 10 - up * 58;
        ell(x, y, 9.5, 9.5, '#3fa7e0');
        line(3, WHITE, x - 8.5, y + 2, x, y + 5, x + 8.5, y + 2);
        ell(x - 3, y - 4, 2.6, 1.8, WHITE, -0.5);
    },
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
    cookie(a, p) {
        const eaten = max(0, floor((p.at - 0.6) / 0.75));
        if (eaten > 3)
            return;
        const bites = COOKIE_BITES.slice(0, eaten);
        const disc = (c: string, R: number) => poly(c, ...Array.from({length: 48}, (_, i): Point => {
            const n = i / 48 * TAU;
            let r = R;
            while (r > 1 && bites.some(b => Math.hypot(cos(n) * r - b[0], sin(n) * r - b[1]) < 9))
                r--;
            return [cos(n) * r, sin(n) * r];
        }));
        at(0, a.my + 14, 0, 1, () => {
            disc('#a86a32', 15.5);
            disc(CRUMB, 13.5);
            for (const [x, y] of [[-6, 3], [3, -3], [6, 6], [-3, -7], [0, 9]]) {
                if (!bites.some(b => Math.hypot(x - b[0], y - b[1]) < 11))
                    ell(x, y, 2.3, 2.1, '#5a2d18');
            }
        });
    },
    juggle(a, p) {
        for (let i = 0; i < 3; i++) {
            const s = p.at / 0.55 + i * 2 / 3, n = floor(s), f = s - n;
            const x = lerp(a.L[0], a.R[0], n % 2 ? 1 - f : f);
            const y = a.L[1] - 9 - 4 * 82 * f * (1 - f);
            ell(x, y, 8, 8, FUN[i]);
            faded(0.65, () => ell(x - 2.5, y - 3, 2.4, 1.8, WHITE));
        }
    },
    party(a) {
        at(a.R[0] + 3, a.R[1] - 4, 0.55, 1, () => {
            poly(VIOLET, [0, 12], [-10, -12], [10, -12]);
            line(4, GOLD, -5, -3, 5, -3);
            ell(0, -13, 10, 3, '#5f45ae');
        });
    },
    balloon(a, p) {
        const [x, y] = a.R, X = x + 4 + sin(p.t * 2) * 4;
        line(1.6, WHITE, x, y, x - 5, y - 20, X, y - 34);
        poly(RED, [X - 4, y - 30], [X, y - 35], [X + 4, y - 30]);
        ell(X, y - 55, 18, 22, RED);
        ell(X - 6, y - 63, 4, 6, '#ff96a8', 0.4);
    },
    bubbles(a) {
        const [x, y] = a.R;
        line(2.6, VIOLET, x, y + 4, x + 4, y - 13);
        oval(x + 6, y - 20, 7, 7);
        stroke(2.6, VIOLET);
    },
    sleep(a, p) {
        nightcap(a, p.t);
        const s = 5 + sin(p.t * 1.6) * 3;
        faded(0.7, () => ell(7 + s, a.my + 3, s, s, '#cdeafc'));
        ell(6 + s * 0.7, a.my + 3 - s * 0.4, s * 0.25, s * 0.2, WHITE, -0.6);
    },
    skate() {
        line(5, VIOLET, -46, -1, -38, 3.5, -28, 3.5);
        line(5, VIOLET, -28, 3.5, 28, 3.5);
        line(5, VIOLET, 28, 3.5, 38, 3.5, 46, -1);
        for (const x of [-25, 25]) {
            ell(x, 8, 4.6, 4.6, GOLD);
            ell(x, 8, 1.6, 1.6, INK);
        }
    },
};

function rainbow(p: Pose): void {
    const grown = min(1, p.at / 1.5), left = min(1, max(0, (1 - p.k) * 5));
    if (grown <= 0)
        return;
    cr.setLineCap(Cairo.LineCap.BUTT);
    faded(left, () => [RED, '#ff9a3c', '#ffd84a', '#5cc98a', '#3fa7e0', VIOLET].forEach((c, i) => {
        oval(0, p.y, 112 - i * 6, 112 - i * 6, 0, PI, PI + PI * grown);
        stroke(6.4, c);
    }));
    cr.setLineCap(Cairo.LineCap.ROUND);
}

const PARTICLES: Record<ParticleKind, (q: DrawnParticle) => void> = {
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

function begin(context: Cairo.Context, width: number, half: number, above: number): void {
    cr = context;
    alpha = 1;
    cr.scale(width / (half * 2), width / (half * 2));
    cr.translate(half, above);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
}

// particles are in units relative to the feet, like everything else here.
// The bed stands on the floor, so it stays down when Mochi hops up.
function placeBed(p: Pose, fn: () => void): void {
    cr.save();
    cr.translate(p.x + (1 - p.bed) * 46, p.y);
    faded(p.bed, fn);
    cr.restore();
}
function bedBack(): void {
    box(-64, -72, 128, 70, 18, WOOD[1]);
    box(-57, -65, 114, 60, 13, WOOD[0]);
    box(-51, -60, 102, 40, 17, '#ece8fb');
    box(-49, -61, 98, 36, 16, WHITE);
    box(-62, -17, 124, 15, 5, '#f3ecdf');
}
function bedFront(p: Pose): void {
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

const WINDOW = {y: -86, r: 27};

// Mochi's homemade rocket. It stands on its fins, and p.rocket runs from 0 to 1 while it is built.
function rocket(p: Pose): void {
    const part = (from: number) => min(1, max(0, (p.rocket - from) * 4));
    const grow = (k: number, fn: () => void) => k > 0 && at(0, -4, 0, k * (1 + sin(k * PI) * 0.25), () => {
        cr.translate(0, 4);
        fn();
    });
    if (p.flame > 0) {
        at(0, -20, PI, p.flame, () => {
            flame(29 + sin(p.t * 31) * 3, 17, '#ff9a3c', p.t, 0);
            flame(18 + sin(p.t * 37) * 2, 9, '#ffe27a', p.t, 2);
        });
    }
    grow(part(0.25), () => {
        for (const d of [-1, 1]) {
            cr.newPath();
            cr.moveTo(36 * d, -62);
            cr.curveTo(62 * d, -50, 68 * d, -24, 62 * d, -2);
            cr.curveTo(52 * d, -13, 40 * d, -18, 22 * d, -19);
            cr.closePath();
            fill(RED);
        }
    });
    grow(part(0), () => {
        const hull = () => {
            cr.newPath();
            cr.moveTo(0, -160);
            cr.curveTo(30, -142, 46, -112, 44, -74);
            cr.curveTo(43, -48, 36, -28, 25, -17);
            cr.curveTo(10, -13, -10, -13, -25, -17);
            cr.curveTo(-36, -28, -43, -48, -44, -74);
            cr.curveTo(-46, -112, -30, -142, 0, -160);
            cr.closePath();
        };
        hull();
        fill('#dfe4f2');
        cr.save();
        hull();
        cr.clip();
        ell(-7, -84, 42, 78, WHITE);
        // The tip and a stripe near the bottom.
        ell(0, -166, 52, 42, RED);
        line(7, RED, -50, -40, 0, -30, 50, -40);
        cr.restore();
    });
    grow(part(0.5), () => {
        ell(0, WINDOW.y, WINDOW.r + 5, WINDOW.r + 5, GOLD);
        ell(0, WINDOW.y, WINDOW.r, WINDOW.r, '#2f4a7d');
        for (const [x, y, s] of [[-15, -100, 1.6], [14, -103, 1.2], [18, -84, 1.5]])
            ell(x, y, s, s, '#fff3c4');
    });
}

// Whatever is behind the window, with light on the glass.
function throughWindow(inside: () => void): void {
    cr.save();
    oval(0, WINDOW.y, WINDOW.r, WINDOW.r);
    cr.clip();
    inside();
    faded(0.35, () => ell(-13, WINDOW.y - 14, 10, 5, WHITE, -0.7));
    cr.restore();
}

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
        WEAR[who === 'mochi' ? mochiOutfit : 'none'](anchors, p.t);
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
    [BODY, LIGHT, SHADE] = who === 'mochi' ? mochiTones : CORAL;
    if (p.shadow > 0)
        faded(0.16, () => ell(p.x, 1, 44 * p.grow, 5, '#000000'));
    if (p.rainbow)
        rainbow(p);
    if (p.bed)
        placeBed(p, bedBack);
    cr.save();
    cr.translate(0, -60);
    cr.rotate(p.tilt);
    cr.translate(0, 60);
    if (p.rocket)
        rocket(p);
    p.aboard ? throughWindow(() => drawBody(who, p)) : drawBody(who, p);
    cr.restore();
    if (p.bed)
        placeBed(p, () => bedFront(p));
    for (const q of particles) {
        // Fade near the canvas edge, so nothing is cut off in a hard line.
        const edge = min(1, max(0, (HALF - 6 - abs(q.x)) / 16), max(0, (q.y + ABOVE - 8) / 16));
        faded(min(1, (q.life - q.t) * 2.5) * edge, () => PARTICLES[q.kind](q));
    }
    cr = NOTHING;
}

function flame(h: number, w: number, c: string, t: number, n: number): void {
    const lean = sin(t * 9 + n) * 3;
    cr.newPath();
    cr.moveTo(0, 0);
    cr.curveTo(-w * 1.3, -2, -w, -h * 0.5, lean, -h);
    cr.curveTo(w, -h * 0.5, w * 1.3, -2, 0, 0);
    fill(c);
}

export const BALL = 15;
export function drawBall(context: Cairo.Context, width: number, spin: number): void {
    begin(context, width, BALL, BALL);
    cr.rotate(spin);
    ell(0, 0, 14, 14, WHITE);
    [RED, GOLD, '#3fa7e0'].forEach((c, i) => {
        cr.newPath();
        cr.moveTo(0, 0);
        cr.arc(0, 0, 14, i * TAU / 3, i * TAU / 3 + PI / 3);
        cr.closePath();
        fill(c);
    });
    ell(0, 0, 3.4, 3.4, WHITE);
    cr = NOTHING;
}
