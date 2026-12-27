import Cairo from 'cairo';
import {GOLD, RED, TAU, WHITE, begin, cr, ell, fill, finish} from '../../drawing/canvas.js';

const {PI} = Math;

export const BALL_RADIUS = 15;

export function drawBall(context: Cairo.Context, width: number, spin: number): void {
    begin(context, width, BALL_RADIUS, BALL_RADIUS);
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
    finish();
}
