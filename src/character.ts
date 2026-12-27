import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {P, match} from 'ts-pattern';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ABOVE, BELOW, FUN, HALF, drawCharacter} from './draw.js';
import {MOVES, ROCKET_SEAT, basePose, between, clamp, isTravelTrick, pick} from './moves.js';
import {BODY_WIDTH, HARD_THROW, NAME, PHRASES} from './settings.js';
import type {Eyes, MoveName, Mouth, Particle, ParticleKind, ParticleLook, Point, Pose, TravelTrick, Trick, Who} from './types.js';

export const S = BODY_WIDTH / 100;
const GRAVITY = 1700;
const WALK_SPEED = 45;
const DRAG_START = 6;
const SLEEPY = ['Mmm… let me sleep…', 'Shhh… five more minutes…', 'Zzz… no… sleepy…'];
const PESTERING = ['Hey. Hey. Hey!', 'Whatcha doing?', 'Look at me!', 'Is that important?', 'Boop. Boop. Boop.', 'Pay attention to meee'];

// Where the pointer and the body were when the button went down.
interface Press {
    px: number;
    py: number;
    x: number;
    h: number;
}

interface Bounds {
    edgeLeft: number;
    edgeRight: number;
    y: number;
    floor: number;
    left: number;
    right: number;
    ceiling: number;
    top: number;
}

interface GoOptions {
    speed?: number;
    how?: 'walk' | 'skate';
    then?: MoveName | null;
}

export function greeting(): string {
    const real = GLib.get_real_name();
    const name = NAME || (real && real !== 'Unknown' ? real.split(' ')[0] : GLib.get_user_name());
    const hour = new Date().getHours();
    const part = hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Hi' : 'Good evening';
    return `${part}, ${name}!`;
}

// The visible screen, minus the top bar. floor is a y position; ceiling and top are heights above it.
export function bounds(): Bounds {
    const a = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
    return {
        edgeLeft: a.x, edgeRight: a.x + a.width, y: a.y, floor: a.y + a.height,
        left: a.x + 60 * S, right: a.x + a.width - 60 * S,
        ceiling: a.height - 100 * S, top: a.height - 90 * S,
    };
}

// Moving an actor's position makes GNOME recalculate its layout, which costs more than drawing Mochi.
// A translation avoids that. The real position only marks which monitor the actor belongs to.
export function place(actor: Clutter.Actor, x: number, y: number): void {
    const {edgeLeft, y: top} = bounds();
    if (actor.x !== edgeLeft || actor.y !== top)
        actor.set_position(edgeLeft, top);
    const dx = Math.round(x) - edgeLeft, dy = Math.round(y) - top;
    if (actor.translation_x !== dx)
        actor.translation_x = dx;
    if (actor.translation_y !== dy)
        actor.translation_y = dy;
}

// Two poses with the same key look the same to within about half a pixel.
function poseKey(p: Pose): string {
    const {round} = Math;
    return [
        p.eyes, p.mouth, p.blink, round(p.sx * 140), round(p.sy * 140), round(p.rot * 70), round(p.lx * 5),
        round(p.ly * 5), round(p.kick * 2), round(p.y * 2), round(p.aL * 25), round(p.aR * 25), p.sit,
    ].join();
}

// Adds an actor above the windows but below the overview, so it never covers the dock or search there.
export function addToDesktop(actor: Clutter.Actor): void {
    Main.layoutManager.addChrome(actor, {trackFullscreen: true});
    Main.layoutManager.uiGroup.set_child_below_sibling(actor, Main.layoutManager.overviewGroup);
}

export class Character {
    who: Who;
    guest: boolean;
    x: number;
    h = 0;                  // pixels above the floor
    dir = 1;
    speed = WALK_SPEED;
    goal = 0;
    angry = false;
    loved = false;
    held = false;
    air = false;
    clock = 0;
    move: MoveName = 'idle';
    t = 0;                  // seconds since the move started
    length = 0;
    pose: Pose = basePose(0);
    particles: Particle[] = [];
    lookAt: Point | null = null; // null looks at the pointer
    cheer: string | null = null;
    joke: string[] = [];

    onTouch: (() => void) | null = null;
    onAsk: (() => void) | null = null;
    onDrop: (() => void) | null = null;
    _onFree: (free: Character) => void;

    canvas: St.DrawingArea;
    hit: St.Widget;
    bubble: St.Label;

    _vx = 0;                // pixels per second
    _vh = 0;
    _spin = 0;
    _spinRate = 0;
    _squash = 0;
    _press: Press | null = null;
    _crashed = false;
    _splat = false;
    _annoyed = false;
    _throws: number[] = [];
    _bubbleLeft = 0;
    _pesteredAt = -Infinity;
    _hovered = 0;
    _sayAgain = 0;
    _rub = 0;
    _rubFrom: Point | null = null;
    _backToBed: 'nap' | 'bedtime' | null = null;
    _bed = 0;
    _cover = 0;
    _blinkAt = between(1, 4);
    _route: Point[] = [];
    _target: Point = [0, 0];
    _then: MoveName | null = null;
    _told = false;
    _gate = Infinity;
    _drawnKey: string | null = null;

    // onFree is called whenever a move ends and somebody has to choose the next one.
    constructor(who: Who, x: number, onFree: (free: Character) => void) {
        this.who = who;
        this.guest = who !== 'mochi';
        this.x = x;
        this._onFree = onFree;
        this.canvas = this._addCanvas();
        this.hit = this._addHit();
        this.bubble = new St.Label({
            style: 'background-color: #faf9f5; color: #3d2a22; border-radius: 14px;' +
                'padding: 6px 12px; font-weight: bold;',
            visible: false,
        });
        for (const actor of [this.canvas, this.hit, this.bubble])
            addToDesktop(actor);
        this.play('idle');
    }

    _addCanvas(): St.DrawingArea {
        const canvas = new St.DrawingArea({
            width: Math.ceil(HALF * 2 * S), height: Math.ceil((ABOVE + BELOW) * S), reactive: false,
        });
        canvas.connect('repaint', area => {
            const cr = area.get_context();
            const [width] = area.get_surface_size();
            const seen = this.particles.map(q => ({
                ...q, x: (q.x - this.x) / S, y: (this.h - q.h) / S + this.pose.y,
            }));
            drawCharacter(cr, width, this.who, this.pose, seen);
            cr.$dispose();
        });
        return canvas;
    }

    // Only the body takes clicks, so windows behind the rest of the canvas stay usable.
    _addHit(): St.Widget {
        const hit = new St.Widget({width: 92 * S, height: 84 * S, reactive: true});
        hit.connect('button-press-event', (_actor, event) => {
            this._pressed(event.get_button());
            return Clutter.EVENT_STOP;
        });
        hit.connect('motion-event', (_actor, event) => {
            this._stroke(...event.get_coords());
            return Clutter.EVENT_PROPAGATE;
        });
        hit.connect('leave-event', () => {
            this._rub = 0;
            this._rubFrom = null;
            return Clutter.EVENT_PROPAGATE;
        });
        return hit;
    }

    // The left button starts a tap or a drag. The others ask for a trick.
    _pressed(button: number): void {
        if (!this.inBed)
            this.onTouch?.();
        match({button, inBed: this.inBed, willing: this.canAct && !this.angry})
            .with({button: 1}, () => {
                const [px, py] = global.get_pointer();
                this._press = {px, py, x: this.x, h: this.h};
            })
            .with({inBed: true}, () => this._tap())
            .with({willing: true}, () => this.onAsk?.())
            .otherwise(() => {});
    }

    destroy(): void {
        for (const actor of [this.canvas, this.hit, this.bubble])
            actor.destroy();
        this._press = null;
    }

    get canAct(): boolean {
        return !this._press && !this.air && this.h === 0;
    }

    get asleep(): boolean {
        return ['night', 'sleep'].includes(this.move);
    }

    // Asleep or on the way there. Nothing you do with the pointer keeps Mochi up.
    get inBed(): boolean {
        return this.asleep || ['bedtime', 'nap'].includes(this.move);
    }

    get calm(): boolean {
        return Boolean(MOVES[this.move].calm) && !this._press && !this.air;
    }

    say(text: string, seconds: number): void {
        this.bubble.text = text;
        this.bubble.show();
        this._bubbleLeft = seconds;
    }

    every(seconds: number): boolean {
        if (this._gate < seconds)
            return false;
        this._gate = 0;
        return true;
    }

    once(fn: () => void): void {
        if (this._told)
            return;
        this._told = true;
        fn();
    }

    // Positions and speeds are in drawing units, relative to the feet. Up is negative.
    puff(kind: ParticleKind, x: number, y: number, vx: number, vy: number, options: Partial<ParticleLook> = {}): void {
        this.particles.push({
            kind, x: this.x + x * S, h: this.h + (this.pose.y - y) * S, vx: vx * S, vh: -vy * S,
            g: 0, drag: 0, s: 7, life: 1.7, t: 0, c: '#ee4866', r: between(-0.3, 0.3), ...options,
        });
    }

    play(name: MoveName): void {
        const move = MOVES[name];
        this.move = name;
        this.t = 0;
        this.length = between(...move.time);
        this._told = false;
        this._gate = Infinity;
        this.cheer = null;
        move.start?.(this);
    }

    goTo(x: number, {speed = WALK_SPEED, how = 'walk', then = null}: GoOptions = {}): void {
        this.goal = x;
        this.speed = speed;
        this._then = then;
        if (this.move !== how)
            this.play(how);
    }

    flyTo(route: Point[], then: MoveName | null = null): void {
        this._route = route;
        this._then = then;
        this._vx = this._vh = 0;
        this.play('float');
    }

    flyAround(): void {
        this.play('build');
    }

    _launch(): void {
        this._vx = this._vh = 0;
        this._aim();
        this.play('rocket');
    }

    _aim(): void {
        const {left, right, ceiling} = bounds();
        this._target = [between(left, right), between(ceiling * 0.35, ceiling * 0.85)];
    }

    _rocketStep(dt: number): false {
        if (this._steer(...this._target, 380, dt) < 60)
            this._aim();
        if (this.t >= this.length && this.h > bounds().ceiling * 0.25)
            this._pop();
        return false;
    }

    _pop(): void {
        for (let i = 0; i < 26; i++) {
            this.puff(pick<ParticleKind>(['conf', 'conf', 'star', 'steam']), between(-35, 35), between(-75, -20),
                between(-190, 190), between(-170, 60), {c: pick(FUN), g: 130, s: between(4, 8), life: between(0.8, 1.6), drag: 1.2});
        }
        // Mochi stays at the same height on screen when the seat disappears.
        this.h += ROCKET_SEAT * S;
        this._fall(0);
        this.say(pick(['POP! Waaaah!', 'Uh-oh!', 'My rocket!']), 1.5);
    }

    pester(): void {
        this._vx = this._vh = 0;
        this._sayAgain = 1;
        this._hovered = 0;
        this.play('pester');
    }

    trick(name: Trick): void {
        isTravelTrick(name) ? this._travelTrick(name) : this.play(name);
    }

    _travelTrick(name: TravelTrick): void {
        const {left, right, top} = bounds();
        const onLeft = this.x < (left + right) / 2;
        match(name)
            .with('hang', () => this.flyTo([[clamp(this.x + between(-300, 300), left, right), top]], 'hang'))
            .with('peek', () => this.goTo(onLeft ? left : right, {speed: 110, then: 'peek'}))
            .with('skate', () => this.goTo(onLeft ? right : left, {speed: 230, how: 'skate'}))
            .exhaustive();
    }

    _flyHome(): void {
        const {left, right} = bounds();
        this.flyTo([[clamp(this.x + between(-250, 250), left, right), 0]]);
    }

    // Turns from this angle to upright on the way down. Hanging is upside down.
    _fall(angle = Math.PI): void {
        this._spin = angle;
        this._spinRate = (2 * Math.PI - angle) / Math.sqrt(2 * Math.max(1, this.h) / GRAVITY);
        this._vx = this._vh = 0;
        this.air = this._splat = true;
        this._crashed = false;
        this.say('Waaaaah!', 1.5);
    }

    _steer(x: number, h: number, topSpeed: number, dt: number): number {
        const dx = x - this.x, dh = h - this.h;
        const gap = Math.hypot(dx, dh) || 1;
        const speed = Math.min(topSpeed, gap * 2.5);
        const k = Math.min(1, dt * 3.5);
        this._vx += (dx / gap * speed - this._vx) * k;
        this._vh += (dh / gap * speed - this._vh) * k;
        this.x += this._vx * dt;
        this.h = Math.max(0, this.h + this._vh * dt);
        return gap;
    }

    _pesterStep(dt: number): false {
        this._pesteredAt = this.clock;
        const [px, py] = global.get_pointer();
        const {left, right, floor, ceiling} = bounds();
        const over = Math.hypot(px - this.x, floor - this.h - 45 * S - py) < 50 * S;
        this._hovered = over ? this._hovered + dt : 0;
        // Hold still when the pointer comes over, so it can be tapped, then slip away.
        if (!over || this._hovered > 1.2) {
            // Stay on the side facing the middle of the screen, so a corner never pushes it onto the pointer.
            const up = floor - py;
            const angle = Math.atan2(ceiling / 2 - up, (left + right) / 2 - px) + Math.sin(this.t * 1.3) * 0.8;
            const away = 95 + 55 * S;
            this._steer(
                clamp(px + Math.cos(angle) * away, left, right),
                clamp(up + Math.sin(angle) * away - 45 * S, 0, ceiling), 420, dt);
        }
        this._sayAgain -= dt;
        if (this._sayAgain <= 0) {
            this.say(pick(PESTERING), 2);
            this._sayAgain = between(2.8, 4);
        }
        if (this.t >= this.length) {
            this.say('Okay, bye!', 1.5);
            this._flyHome();
        }
        return false;
    }

    _flyStep(dt: number): false {
        const [x, h] = this._route[0];
        const last = this._route.length === 1;
        const gap = this._steer(x, h, 260, dt);
        match({last, then: this._then, gap, h: this.h})
            .with({last: false, gap: P.number.lt(60)}, () => this._route.shift())
            .with({last: true, then: P.nonNullable, gap: P.number.lt(10)}, ({then}) => {
                this.x = x;
                this.h = h;
                this._vx = this._vh = 0;
                this.play(then);
            })
            .with({last: true, then: null, h: P.number.lt(3)}, () => {
                this.h = this._vx = this._vh = 0;
                this.play('hop');
            })
            .otherwise(() => {});
        return false;
    }

    _travelStep(dt: number): boolean {
        const gap = this.goal - this.x;
        this.dir = Math.sign(gap) || this.dir;
        this.x += clamp(gap, -this.speed * dt, this.speed * dt);
        if (Math.abs(gap) >= 1)
            return false;
        if (this._then) {
            this.play(this._then);
            return false;
        }
        return true;
    }

    _stroke(px: number, py: number): void {
        if (!this.canAct)
            return;
        if (this._rubFrom)
            this._rub += Math.hypot(px - this._rubFrom[0], py - this._rubFrom[1]);
        this._rubFrom = [px, py];
        if (this._rub <= 260)
            return;
        match({asleep: this.asleep, likesIt: this.calm || this.move === 'walk'})
            .with({asleep: true}, () => {
                // Nothing you do with the pointer wakes Mochi.
                this._rub = 0;
                this.puff('heart', between(-30, 30), -80, 0, -26);
            })
            .with({likesIt: true}, () => {
                this._rub = 0;
                this.play('pet');
                this.say(pick(['Hehe, that tickles!', 'More, please.', 'Best day ever.']), 1.8);
            })
            .otherwise(() => {});
    }

    _tap(): void {
        match({angry: this.angry, move: this.move, air: this.air, inBed: this.inBed, high: this.h > 0})
            .with({angry: true, move: 'cookie'}, () => {})
            .with({angry: true}, () => this.play('cookie'))
            .with({move: 'pester'}, () => {
                this.say(pick(['Okay, okay! Going!', 'Hehe, got your attention.']), 2);
                this._flyHome();
            })
            .with({move: 'hang', air: false}, () => this._fall())
            .with({move: 'rocket', air: false}, () => this._pop())
            .with({inBed: true}, () => this.say(pick(SLEEPY), 2.5))
            .with({high: true}, () => {
                this.say('Boop!', 1.4);
                this._hearts();
            })
            .otherwise(() => {
                const line = this._tapLine(); // Playing the hop changes the pose it depends on.
                this.play('hop');
                this.loved = true;
                this.say(line, 2.5);
                this._hearts();
            });
    }

    _tapLine(): string {
        return match({asleep: this.pose.prop === 'sleep', guest: this.guest, greets: Math.random() < 0.25})
            .with({asleep: true}, () => 'I\'m awake! I\'m awake!')
            .with({guest: true}, () => pick(['Hi hi!', 'Hehe!', 'Hi, friend!']))
            .with({greets: true}, () => greeting())
            .otherwise(() => pick(['Boop!', 'I\'m Mochi!', 'Hehe!', ...PHRASES]));
    }

    _hearts(): void {
        for (let i = 0; i < 4; i++)
            this.puff('heart', between(-35, 35), -85, between(-20, 20), -40);
    }

    // How Mochi feels about being picked up.
    get _mood(): 'angry' | 'sleepy' | 'happy' {
        if (this.angry)
            return 'angry';
        return this._backToBed ? 'sleepy' : 'happy';
    }

    _heldStep(dt: number): void {
        const [px, py, mods] = global.get_pointer();
        const from = this._press;
        if (!from)
            return;
        if (!(mods & Clutter.ModifierType.BUTTON1_MASK)) {
            this._press = null;
            this.held ? this._letGo() : this._tap();
            return;
        }
        if (!this.held && Math.hypot(px - from.px, py - from.py) > DRAG_START) {
            this.held = true;
            this._annoyed = this.clock - this._pesteredAt < 8;
            this._vx = this._vh = 0;
            // Caught again before landing, Mochi is still on the way to bed.
            this._backToBed = match(this.move)
                .with('night', 'bedtime', () => 'bedtime' as const)
                .with('sleep', 'nap', () => 'nap' as const)
                .otherwise(() => this._backToBed);
            this.play('idle');
            this.say(match(this._mood)
                .with('angry', () => 'Put me DOWN.')
                .with('sleepy', () => pick(SLEEPY))
                .with('happy', () => pick(['Wheee!', 'Where are we going?', 'Up I go!']))
                .exhaustive(), 1.5);
        }
        if (!this.held)
            return;
        const {left, right, ceiling} = bounds();
        const x = clamp(from.x + px - from.px, left, right);
        const h = clamp(from.h + from.py - py, 0, ceiling);
        this._vx += ((x - this.x) / dt - this._vx) * 0.45;
        this._vh += ((h - this.h) / dt - this._vh) * 0.45;
        this.x = x;
        this.h = h;
        this._spin += (clamp(this._vx / 1500, -0.6, 0.6) - this._spin) * 0.2;
    }

    _letGo(): void {
        this.held = false;
        this.air = true;
        this.onDrop?.();
        this._crashed = this._splat = false;
        this._spinRate = 0;
        if (!this.guest && Math.hypot(this._vx, this._vh) > HARD_THROW) {
            this._throws = this._throws.filter(t => this.clock - t < 60);
            this._throws.push(this.clock);
            if (this._annoyed || this._throws.length >= 3)
                this.angry = true;
        }
        this._vx = clamp(this._vx, -2200, 2200);
        this._vh = clamp(this._vh, -1500, 1700);
    }

    _airStep(dt: number): void {
        const {left, right, ceiling} = bounds();
        this._vh -= GRAVITY * dt;
        this.x += this._vx * dt;
        this.h += this._vh * dt;
        this._spin += (this._spinRate + this._vx * 0.012) * dt;
        if (this.x < left || this.x > right) {
            this.x = clamp(this.x, left, right);
            this._crashed ||= Math.abs(this._vx) > 600;
            this._vx *= -0.6;
        }
        if (this.h > ceiling && !this._splat) {
            this.h = ceiling;
            this._vh = -Math.abs(this._vh) * 0.4;
        }
        if (this.h > 0)
            return;
        this.h = 0;
        if (!this._splat) {
            this._squash = Math.min(0.32, Math.abs(this._vh) / 2500);
            if (Math.abs(this._vh) > 380) {
                this._vh *= -0.45;
                this._vx *= 0.6;
                return;
            }
        }
        this.air = false;
        this._spin = this._spinRate = this._vx = this._vh = 0;
        this._land();
        this._backToBed = null;
    }

    _land(): void {
        match({angry: this.angry, splat: this._splat, bed: this._backToBed, crashed: this._crashed})
            .with({angry: true}, () => {
                this._throws = [];
                this.play('sulk');
                this.say(pick(['Hmph! That was rude.', 'I am NOT talking to you.', 'Only a cookie can fix this.']), 4);
            })
            .with({splat: true}, () => {
                this.play('splat');
                for (let i = 0; i < 8; i++)
                    this.puff('star', between(-50, 50), -14, between(-70, 70), between(-90, -30), {c: '#ffc93c', g: 120, s: between(4, 7)});
            })
            .with({bed: P.nonNullable}, ({bed}) => this.play(bed))
            .with({crashed: true}, () => {
                this.play('dizzy');
                this.say(pick(['Whoa… two of you!', 'Again! Again!']), 2.2);
            })
            .otherwise(() => this.play('hop'));
    }

    _moveStep(dt: number): void {
        const move = MOVES[this.move];
        this.t += dt;
        move.tick?.(this, this.t, dt);
        const done = match(move.motion)
            .with('pester', () => this._pesterStep(dt))
            .with('float', () => this._flyStep(dt))
            .with('rocket', () => this._rocketStep(dt))
            .with('travel', () => this._travelStep(dt))
            .with(undefined, () => this.t >= this.length)
            .exhaustive();
        if (done)
            this._endMove();
    }

    _endMove(): void {
        const {next, ending} = MOVES[this.move];
        const carryOn = () => next ? this.play(next) : this._onFree(this);
        this.loved = false;
        match(ending)
            .with('launch', () => this._launch())
            .with('fall', () => this._fall())
            .with('forgive', () => {
                this.angry = false;
                carryOn();
            })
            .with('cool down', () => {
                this.angry = false;
                this.say('Fine. I missed you anyway.', 3);
                carryOn();
            })
            .with(undefined, carryOn)
            .exhaustive();
    }

    _bedStep(dt: number): void {
        const inBed = this.inBed ||
            ['morning', 'getup'].includes(this.move) && this.t < 1.8;
        const tucked = this.asleep || ['bedtime', 'nap'].includes(this.move) && this.t > 3.7;
        const towards = (value: number, on: boolean, speed: number) => clamp(value + (on ? dt : -dt) * speed, 0, 1);
        this._bed = this.held || this.air ? 0 : towards(this._bed, inBed, 1.6);
        this._cover = towards(this._cover, tucked, 1.8);
    }

    _makePose(): Pose {
        const p = basePose(this.clock);
        const [mx, my] = this.lookAt ?? global.get_pointer();
        const dx = (mx - this.x) / 200, dy = (my - (bounds().floor - this.h - 48 * S)) / 200;
        const far = Math.max(1, Math.hypot(dx, dy));
        p.lx = dx / far;
        p.ly = dy / far;
        p.blink = this.clock > this._blinkAt;
        this.held || this.air ? this._dangle(p) : this._perform(p);
        p.bed = this._bed;
        p.cover = this._cover;
        if (p.prop === 'balloon')
            p.rot += clamp(this._vx / 1400, -0.25, 0.25);
        if (this.move === 'rocket')
            p.tilt = clamp(this._vx / 1000, -0.3, 0.3);
        p.rot += this._spin;
        p.sy -= this._squash;
        p.sx += this._squash * 0.7;
        p.shadow = this.h + p.y * S > 1 ? 0 : 1;
        return p;
    }

    _dangle(p: Pose): void {
        // Only while held: on the way down everybody is wide awake.
        [p.eyes, p.mouth] = match<{mood: 'angry' | 'sleepy' | 'happy', held: boolean}, [Eyes, Mouth]>({mood: this._mood, held: this.held})
            .with({mood: 'angry'}, () => ['angry', 'frown'])
            .with({mood: 'sleepy', held: true}, () => ['shut', 'smile'])
            .otherwise(() => ['wide', 'open']);
        p.aL = p.aR = 0.85 + Math.sin(this.clock * 16) * 0.1;
        p.dangle = 1;
        p.step = this.clock * 14;
    }

    _perform(p: Pose): void {
        p.at = this.t;
        p.k = Math.min(1, this.t / this.length);
        MOVES[this.move].pose(p, this.t, p.k, this);
    }

    // clock is shared, so friends can dance in step.
    tick(dt: number, clock: number): void {
        this.clock = clock;
        this._gate += dt;
        this._bedStep(dt);
        if (clock > this._blinkAt + 0.16)
            this._blinkAt = clock + between(2, 5);
        this._squash *= Math.exp(-dt * 6);

        match({pressed: this._press !== null, air: this.air})
            .with({pressed: true}, () => this._heldStep(dt))
            .with({air: true}, () => this._airStep(dt))
            .otherwise(() => this._moveStep(dt));

        const {left, right, floor} = bounds();
        if (!this.guest)
            this.x = clamp(this.x, left, right);
        for (const q of this.particles) {
            q.t += dt;
            q.vh -= q.g * S * dt;
            q.vx *= 1 - q.drag * dt;
            q.vh *= 1 - q.drag * dt;
            q.x += q.vx * dt;
            q.h += q.vh * dt;
            if (q.g && q.h < 0)
                q.h = q.vh = q.vx = 0;
        }
        this.particles = this.particles.filter(q => q.t < q.life);

        const p = this.pose = this._makePose();
        const feet = floor - this.h - p.y * S;
        place(this.canvas, this.x - HALF * S, feet - ABOVE * S);
        place(this.hit, this.x + (p.x - 46) * S, feet - (84 + p.lift) * S);
        const key = MOVES[this.move].quiet && this.calm && !this._bed && !this.particles.length ? poseKey(p) : null;
        if (key === null || key !== this._drawnKey)
            this.canvas.queue_repaint();
        this._drawnKey = key;
        this._placeBubble(dt, feet);
    }

    _placeBubble(dt: number, feet: number): void {
        this._bubbleLeft -= dt;
        // GNOME shows every tracked actor again after full screen, so check this each time.
        if (this._bubbleLeft <= 0) {
            this.bubble.hide();
            return;
        }
        const {edgeLeft, edgeRight, y: top} = bounds();
        const [, width] = this.bubble.get_preferred_width(-1);
        const [, height] = this.bubble.get_preferred_height(-1);
        const p = this.pose;
        const extra = match(p.prop)
            .with('balloon', () => 50)
            .with('juggle', () => 45)
            .with('sleep', () => 24)
            .otherwise(() => this.who === 'pinch' ? 0 : 4) + (p.aboard ? p.lift + 22 : 0);
        let y = feet - (94 * p.grow * Math.max(p.sy, 0.5) + extra) * S - height - 4;
        if (y < top)
            y = feet + 8;
        place(this.bubble, clamp(this.x - width / 2, edgeLeft + 8, edgeRight - 8 - width), y);
    }
}
