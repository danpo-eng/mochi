// The brush: colours and simple shapes that everything else is drawn with.
// Mochi is about 100 wide and 89 tall, with its feet at (0, 0) and up negative.
import Cairo from 'cairo';
import {lerp} from '../core/math.js';
import type {Point} from '../core/types.js';

const {sin, cos, round, PI} = Math;

export const HALF = 120;
export const ABOVE = 172;
export const BELOW = 14;
export const TAU = Math.PI * 2;
export const INK = '#2e1610';
export const CORAL: Tones = ['#e07f5e', '#f3a585', '#c4633f'];
export const PINK = '#ff8d8a', RED = '#ee4866', GOLD = '#ffc93c', BLUE = '#4b5fc0';
export const WOOD = ['#c98a55', '#a86a3c'];
export const MOUTH = '#7a2320', VIOLET = '#8a6be0', CRUMB = '#dda15e', WHITE = '#ffffff';
export const FUN = [RED, GOLD, '#3fa7e0', VIOLET, WHITE];

// Set while something is being drawn. Drawing at any other time is a mistake, and fails.
const NOTHING = null as unknown as Cairo.Context;
export let cr = NOTHING;
let alpha = 1;

type Rgb = [r: number, g: number, b: number];

const colors = new Map<string, Rgb>();

// The three body tones of whoever is being drawn. Friends stay coral.
export let [BODY, LIGHT, SHADE] = CORAL;

export function rgb(hex: string): Rgb {
    const known = colors.get(hex);
    if (known)
        return known;
    const part = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
    const color: Rgb = [part(1), part(3), part(5)];
    colors.set(hex, color);
    return color;
}

export function mix(a: string, b: string, k: number): string {
    const from = rgb(a), to = rgb(b);
    return `#${from.map((v, i) => round(lerp(v, to[i], k) * 255).toString(16).padStart(2, '0')).join('')}`;
}

export function paint(hex: string): void {
    cr.setSourceRGBA(...rgb(hex), alpha);
}

export function fill(c: string): void {
    paint(c);
    cr.fill();
}

export function stroke(w: number, c: string): void {
    paint(c);
    cr.setLineWidth(w);
    cr.stroke();
}

export function faded(a: number, fn: () => void): void {
    const old = alpha;
    alpha *= a;
    fn();
    alpha = old;
}

export function at(x: number, y: number, r: number, s: number, fn: () => void): void {
    cr.save();
    cr.translate(x, y);
    cr.rotate(r);
    cr.scale(s, s);
    fn();
    cr.restore();
}

export function oval(x: number, y: number, rx: number, ry: number, r = 0, from = 0, to = TAU): void {
    cr.save();
    cr.translate(x, y);
    cr.rotate(r);
    cr.scale(rx, ry);
    cr.newPath();
    cr.arc(0, 0, 1, from, to);
    cr.restore();
}

export function ell(x: number, y: number, rx: number, ry: number, c: string, r = 0): void {
    oval(x, y, rx, ry, r);
    fill(c);
}

export function rect(x: number, y: number, w: number, h: number, c: string): void {
    cr.rectangle(x, y, w, h);
    fill(c);
}

export function box(x: number, y: number, w: number, h: number, r: number, c: string): void {
    cr.newPath();
    cr.arc(x + r, y + r, r, PI, PI * 1.5);
    cr.arc(x + w - r, y + r, r, PI * 1.5, TAU);
    cr.arc(x + w - r, y + h - r, r, 0, PI / 2);
    cr.arc(x + r, y + h - r, r, PI / 2, PI);
    cr.closePath();
    fill(c);
}

export function poly(c: string, ...pts: Point[]): void {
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
export function line(w: number, c: string, ...p: Line | Curve): void {
    cr.newPath();
    cr.moveTo(p[0], p[1]);
    isCurve(p) ? curveTo(p) : cr.lineTo(p[2], p[3]);
    stroke(w, c);
}

export const heart = (x: number, y: number, s: number, c: string, r = 0): void => at(x, y, r, s, () => {
    cr.newPath();
    cr.moveTo(0, 0.9);
    cr.curveTo(-1.5, -0.1, -1, -1.1, -0.45, -1);
    cr.curveTo(-0.15, -0.95, 0, -0.7, 0, -0.5);
    cr.curveTo(0, -0.7, 0.15, -0.95, 0.45, -1);
    cr.curveTo(1, -1.1, 1.5, -0.1, 0, 0.9);
    fill(c);
});

export const star = (x: number, y: number, s: number, c: string, r = 0): void => at(x, y, r, s, () =>
    poly(c, ...Array.from({length: 10}, (_, i): Point => {
        const a = i * PI / 5 - PI / 2, q = i % 2 ? 0.48 : 1;
        return [cos(a) * q, sin(a) * q];
    })));

export function begin(context: Cairo.Context, width: number, half: number, above: number): void {
    cr = context;
    alpha = 1;
    cr.scale(width / (half * 2), width / (half * 2));
    cr.translate(half, above);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
}

export function finish(): void {
    cr = NOTHING;
}

export type Tones = [body: string, light: string, shade: string];
export function useTones(tones: Tones): void {
    [BODY, LIGHT, SHADE] = tones;
}
