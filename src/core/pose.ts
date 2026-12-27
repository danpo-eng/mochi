import type {Pose} from './types.js';

const {sin} = Math;

export function basePose(t: number): Pose {
    return {
        x: 0, y: 0, rot: 0, sx: 1, sy: 1 + sin(t * 2.6) * 0.018, grow: 1,
        aL: 0.12, aR: 0.12, reach: 1, step: null, stride: 0, dangle: 0, sit: false, kick: 0, hang: false,
        figure: null, made: 0, rocket: 0, aboard: false, flame: 0, lift: 0, tilt: 0,
        eyes: 'open', mouth: 'smile', blush: 0.75, lx: 0, ly: 0, blink: false,
        prop: null, dir: 1, rainbow: false, bed: 0, cover: 0, shadow: 1, t, at: 0, k: 0,
    };
}
