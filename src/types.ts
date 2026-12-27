import type {Character} from './character.js';

export type Point = [x: number, y: number];

export type Friend = 'sunny' | 'pinch' | 'pixel';
export type Who = 'mochi' | Friend;

export type Outfit = 'none' | 'phones' | 'party' | 'beanie' | 'flower';
export type Eyes = 'open' | 'shut' | 'happy' | 'heart' | 'star' | 'dizzy' | 'wide' | 'angry';
export type Mouth = 'smile' | 'open' | 'o' | 'yawn' | 'chew' | 'frown';
export type Prop = 'hug' | 'cookie' | 'juggle' | 'party' | 'balloon' | 'bubbles' | 'sleep' | 'skate' | 'ball' | 'carving';
export type Figure = 'heart' | 'star' | 'cat' | 'mochi';

// What Mochi does alone while sitting.
export type Pastime = 'ball' | 'carve';
export type Habit = Pastime | 'sit' | 'walk' | 'idle' | 'trick' | 'fly';
export type EventName = 'pester' | 'visit';

// Tricks that start on the spot, and tricks that need to get somewhere first.
export type SpotTrick =
    | 'dance' | 'hug' | 'kind' | 'joke' | 'sneeze' | 'trip' | 'juggle' | 'flip' | 'party' | 'balloon' | 'bubbles' | 'rainbow';
export type TravelTrick = 'hang' | 'peek' | 'skate';
export type Trick = SpotTrick | TravelTrick;

export type MoveName =
    | Trick
    | Pastime
    | 'idle' | 'sit' | 'walk' | 'hop' | 'pet' | 'wave' | 'splat' | 'dizzy' | 'sulk' | 'cookie'
    | 'bedtime' | 'night' | 'morning'
    | 'build' | 'rocket' | 'float' | 'pester'
    | 'ready' | 'toss' | 'groove' | 'laugh';

// How a body is drawn at one moment.
export interface Pose {
    x: number;
    y: number;
    rot: number;
    sx: number;
    sy: number;
    grow: number;
    aL: number;             // arms: 0 rests at the side, 1 points up
    aR: number;
    reach: number;
    step: number | null;    // walking phase, null stands still
    stride: number;
    dangle: number;
    sit: boolean;
    kick: number;
    hang: boolean;
    rocket: number;
    aboard: boolean;
    flame: number;
    lift: number;
    tilt: number;
    eyes: Eyes;
    mouth: Mouth;
    blush: number;
    lx: number;             // where the eyes look, -1 to 1
    ly: number;
    blink: boolean;
    prop: Prop | null;
    figure: Figure | null;  // what is being carved
    made: number;           // how much of it, 0 to 1
    dir: number;
    rainbow: boolean;
    bed: number;
    cover: number;
    shadow: number;
    t: number;
    at: number;             // seconds since the move started
    k: number;              // the same from 0 to 1
}

export type ParticleKind = 'heart' | 'star' | 'dot' | 'steam' | 'note' | 'z' | 'conf' | 'bubble';

export interface ParticleLook {
    g: number;
    drag: number;
    s: number;
    life: number;
    t: number;
    c: string;
    r: number;
}

// Floating in the world, with h pixels above the floor.
export interface Particle extends ParticleLook {
    kind: ParticleKind;
    x: number;
    h: number;
    vx: number;
    vh: number;
}

// The same in drawing units, relative to the feet.
export type DrawnParticle = Particle & {y: number};

// Something Mochi can do.
export interface Move {
    time: [shortest: number, longest: number]; // seconds
    pose(p: Pose, t: number, k: number, b: Character): void;
    start?(b: Character): void;
    tick?(b: Character, t: number, dt: number): void;
    next?: MoveName;
    calm?: true;
    quiet?: true;
    // How the body gets around while this move plays. Without one it stays in place.
    motion?: 'travel' | 'pester' | 'float' | 'rocket';
    // What happens at the end, before the next move.
    ending?: 'launch' | 'fall' | 'forgive' | 'cool down';
}
