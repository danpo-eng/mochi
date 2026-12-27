import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ABOVE, BELOW, FUN, HALF, drawCharacter} from './draw.js';
import {MOVES, ROCKET_SEAT, basePose, between, clamp, pick} from './moves.js';
import {BODY_WIDTH, HARD_THROW, NAME, PHRASES, SULK_SECONDS} from './settings.js';

export const S = BODY_WIDTH / 100;
const GRAVITY = 1700;
const WALK_SPEED = 45;
const DRAG_START = 6;
const SLEEPY = ['Mmm… let me sleep…', 'Shhh… five more minutes…', 'Zzz… no… sleepy…'];
const PESTERING = ['Hey. Hey. Hey!', 'Whatcha doing?', 'Look at me!', 'Is that important?', 'Boop. Boop. Boop.', 'Pay attention to meee'];

export function greeting() {
    const real = GLib.get_real_name();
    const name = NAME || (real && real !== 'Unknown' ? real.split(' ')[0] : GLib.get_user_name());
    const hour = new Date().getHours();
    const part = hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Hi' : 'Good evening';
    return `${part}, ${name}!`;
}

// The visible screen, minus the top bar. floor is a y position; ceiling and top are heights above it.
export function bounds() {
    const a = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
    return {
        edgeLeft: a.x, edgeRight: a.x + a.width, y: a.y, floor: a.y + a.height,
        left: a.x + 60 * S, right: a.x + a.width - 60 * S,
        ceiling: a.height - 100 * S, top: a.height - 90 * S,
    };
}

// Moving an actor's position makes GNOME recalculate its layout, which costs more than drawing Mochi.
// A translation avoids that. The real position only marks which monitor the actor belongs to.
export function place(actor, x, y) {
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
function poseKey(p) {
    const {round} = Math;
    return [
        p.eyes, p.mouth, p.blink, round(p.sx * 140), round(p.sy * 140), round(p.rot * 70), round(p.lx * 5),
        round(p.ly * 5), round(p.kick * 2), round(p.y * 2), round(p.aL * 25), round(p.aR * 25), p.sit,
    ].join();
}

// Adds an actor above the windows but below the overview, so it never covers the dock or search there.
export function addToDesktop(actor) {
    Main.layoutManager.addChrome(actor, {trackFullscreen: true});
    Main.layoutManager.uiGroup.set_child_below_sibling(actor, Main.layoutManager.overviewGroup);
}

export class Character {
    // onFree is called whenever a move ends and somebody has to choose the next one.
    constructor(who, x, onFree) {
        this.who = who;
        this.x = x;
        this.h = 0;             // pixels above the floor
        this.dir = 1;
        this.speed = WALK_SPEED;
        this.guest = who !== 'mochi';
        this.angry = this.loved = this.held = this.air = false;
        this.clock = 0;
        this.particles = [];
        this.lookAt = null;     // null looks at the pointer
        this._onFree = onFree;
        this._vx = this._vh = 0; // pixels per second
        this._spin = this._spinRate = this._squash = 0;
        this._press = null;
        this._crashed = this._splat = false;
        this._throws = [];
        this._bubbleLeft = 0;
        this._pesteredAt = -Infinity;
        this._rub = 0;
        this._backToBed = null;
        this._bed = this._cover = 0;
        this._blinkAt = between(1, 4);
        this.pose = basePose(0);
        this._addActors();
        this.play('idle');
    }

    _addActors() {
        this.canvas = new St.DrawingArea({
            width: Math.ceil(HALF * 2 * S), height: Math.ceil((ABOVE + BELOW) * S), reactive: false,
        });
        this.canvas.connect('repaint', area => {
            const cr = area.get_context();
            const [width] = area.get_surface_size();
            const seen = this.particles.map(q => ({
                ...q, x: (q.x - this.x) / S, y: (this.h - q.h) / S + this.pose.y,
            }));
            drawCharacter(cr, width, this.who, this.pose, seen);
            cr.$dispose();
        });

        // Only the body takes clicks, so windows behind the rest of the canvas stay usable.
        this.hit = new St.Widget({width: 92 * S, height: 84 * S, reactive: true});
        this.hit.connect('button-press-event', (_actor, event) => {
            if (!this.inBed)
                this.onTouch?.();
            if (event.get_button() === 1) {
                const [px, py] = global.get_pointer();
                this._press = {px, py, x: this.x, h: this.h};
            } else if (this.inBed) {
                this._tap();
            } else if (this.canAct && !this.angry) {
                this.onAsk?.();
            }
            return Clutter.EVENT_STOP;
        });
        this.hit.connect('motion-event', (_actor, event) => {
            this._stroke(...event.get_coords());
            return Clutter.EVENT_PROPAGATE;
        });
        this.hit.connect('leave-event', () => {
            this._rub = 0;
            this._rubFrom = null;
            return Clutter.EVENT_PROPAGATE;
        });

        this.bubble = new St.Label({
            style: 'background-color: #faf9f5; color: #3d2a22; border-radius: 14px;' +
                'padding: 6px 12px; font-weight: bold;',
            visible: false,
        });
        for (const actor of [this.canvas, this.hit, this.bubble])
            addToDesktop(actor);
    }

    destroy() {
        for (const actor of [this.canvas, this.hit, this.bubble])
            actor.destroy();
        this._press = null;
    }

    get canAct() {
        return !this._press && !this.air && this.h === 0;
    }

    get asleep() {
        return ['night', 'sleep'].includes(this.move);
    }

    // Asleep or on the way there. Nothing you do with the pointer keeps Mochi up.
    get inBed() {
        return this.asleep || ['bedtime', 'nap'].includes(this.move);
    }

    get calm() {
        return Boolean(MOVES[this.move].calm) && !this._press && !this.air;
    }

    say(text, seconds) {
        this.bubble.text = text;
        this.bubble.show();
        this._bubbleLeft = seconds;
    }

    every(seconds) {
        if (this._gate < seconds)
            return false;
        this._gate = 0;
        return true;
    }

    once(fn) {
        if (this._told)
            return;
        this._told = true;
        fn();
    }

    // Positions and speeds are in drawing units, relative to the feet. Up is negative.
    puff(kind, x, y, vx, vy, options = {}) {
        this.particles.push({
            kind, x: this.x + x * S, h: this.h + (this.pose.y - y) * S, vx: vx * S, vh: -vy * S,
            g: 0, drag: 0, s: 7, life: 1.7, t: 0, c: '#ee4866', r: between(-0.3, 0.3), ...options,
        });
    }

    play(name) {
        const move = MOVES[name];
        this.move = name;
        this.t = 0;
        this.length = name === 'sulk' ? SULK_SECONDS : between(...move.time);
        this._told = false;
        this._gate = Infinity;
        this.cheer = null;
        move.start?.(this);
    }

    goTo(x, {speed = WALK_SPEED, how = 'walk', then = null} = {}) {
        this.goal = x;
        this.speed = speed;
        this._then = then;
        if (this.move !== how)
            this.play(how);
    }

    flyTo(route, then = null) {
        this._route = route;
        this._then = then;
        this._vx = this._vh = 0;
        this.play('float');
    }

    flyAround() {
        this.play('build');
    }

    _launch() {
        this._vx = this._vh = 0;
        this._aim();
        this.play('rocket');
    }

    _aim() {
        const {left, right, ceiling} = bounds();
        this._target = [between(left, right), between(ceiling * 0.35, ceiling * 0.85)];
    }

    _rocketStep(dt) {
        if (this._steer(...this._target, 380, dt) < 60)
            this._aim();
        if (this.t >= this.length && this.h > bounds().ceiling * 0.25)
            this._pop();
    }

    _pop() {
        for (let i = 0; i < 26; i++) {
            this.puff(pick(['conf', 'conf', 'star', 'steam']), between(-35, 35), between(-75, -20),
                between(-190, 190), between(-170, 60), {c: pick(FUN), g: 130, s: between(4, 8), life: between(0.8, 1.6), drag: 1.2});
        }
        // Mochi stays at the same height on screen when the seat disappears.
        this.h += ROCKET_SEAT * S;
        this._fall(0);
        this.say(pick(['POP! Waaaah!', 'Uh-oh!', 'My rocket!']), 1.5);
    }

    pester() {
        this._vx = this._vh = 0;
        this._sayAgain = 1;
        this._hovered = 0;
        this.play('pester');
    }

    trick(name) {
        const {left, right, top} = bounds();
        if (name === 'hang') {
            this.flyTo([[clamp(this.x + between(-300, 300), left, right), top]], 'hang');
        } else if (name === 'peek') {
            const side = this.x < (left + right) / 2 ? left : right;
            this.goTo(side, {speed: 110, then: 'peek'});
        } else if (name === 'skate') {
            this.goTo(this.x < (left + right) / 2 ? right : left, {speed: 230, how: 'skate'});
        } else {
            this.play(name);
        }
    }

    _flyHome() {
        const {left, right} = bounds();
        this.flyTo([[clamp(this.x + between(-250, 250), left, right), 0]]);
    }

    // Turns from this angle to upright on the way down. Hanging is upside down.
    _fall(angle = Math.PI) {
        this._spin = angle;
        this._spinRate = (2 * Math.PI - angle) / Math.sqrt(2 * Math.max(1, this.h) / GRAVITY);
        this._vx = this._vh = 0;
        this.air = this._splat = true;
        this._crashed = false;
        this.say('Waaaaah!', 1.5);
    }

    _steer(x, h, topSpeed, dt) {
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

    _pesterStep(dt) {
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
    }

    _flyStep(dt) {
        const [x, h] = this._route[0];
        const last = this._route.length === 1;
        const gap = this._steer(x, h, 260, dt);
        if (!last) {
            if (gap < 60)
                this._route.shift();
        } else if (this._then && gap < 10) {
            this.x = x;
            this.h = h;
            this._vx = this._vh = 0;
            this.play(this._then);
        } else if (!this._then && this.h < 3) {
            this.h = this._vx = this._vh = 0;
            this.play('hop');
        }
    }

    _travelStep(dt) {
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

    _stroke(px, py) {
        if (!this.canAct)
            return;
        if (this._rubFrom)
            this._rub += Math.hypot(px - this._rubFrom[0], py - this._rubFrom[1]);
        this._rubFrom = [px, py];
        if (this._rub > 260 && this.asleep) {
            // Nothing you do with the pointer wakes Mochi.
            this._rub = 0;
            this.puff('heart', between(-30, 30), -80, 0, -26);
        } else if (this._rub > 260 && (this.calm || this.move === 'walk')) {
            this._rub = 0;
            this.play('pet');
            this.say(pick(['Hehe, that tickles!', 'More, please.', 'Best day ever.']), 1.8);
        }
    }

    _tap() {
        if (this.angry) {
            if (this.move !== 'cookie')
                this.play('cookie');
            return;
        }
        if (this.move === 'pester') {
            this.say(pick(['Okay, okay! Going!', 'Hehe, got your attention.']), 2);
            this._flyHome();
            return;
        }
        if (this.move === 'hang' && !this.air) {
            this._fall();
            return;
        }
        if (this.move === 'rocket' && !this.air) {
            this._pop();
            return;
        }
        if (this.inBed) {
            this.say(pick(SLEEPY), 2.5);
            return;
        }
        const asleep = this.pose.prop === 'sleep';
        if (this.h > 0) {
            this.say('Boop!', 1.4);
        } else {
            this.play('hop');
            this.loved = true;
            this.say(asleep ? 'I\'m awake! I\'m awake!'
                : this.guest ? pick(['Hi hi!', 'Hehe!', 'Hi, friend!'])
                    : Math.random() < 0.25 ? greeting() : pick(['Boop!', 'I\'m Mochi!', 'Hehe!', ...PHRASES]), 2.5);
        }
        for (let i = 0; i < 4; i++)
            this.puff('heart', between(-35, 35), -85, between(-20, 20), -40);
    }

    _heldStep(dt) {
        const [px, py, mods] = global.get_pointer();
        const from = this._press;
        if (!(mods & Clutter.ModifierType.BUTTON1_MASK)) {
            this._press = null;
            if (this.held)
                this._letGo();
            else
                this._tap();
            return;
        }
        if (!this.held && Math.hypot(px - from.px, py - from.py) > DRAG_START) {
            this.held = true;
            this._annoyed = this.clock - this._pesteredAt < 8;
            this._vx = this._vh = 0;
            // Caught again before landing, Mochi is still on the way to bed.
            this._backToBed = {night: 'bedtime', bedtime: 'bedtime', sleep: 'nap', nap: 'nap'}[this.move] ?? this._backToBed;
            this.play('idle');
            this.say(this.angry ? 'Put me DOWN.' : this._backToBed ? pick(SLEEPY) : pick(['Wheee!', 'Where are we going?', 'Up I go!']), 1.5);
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

    _letGo() {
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

    _airStep(dt) {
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
        if (this.angry) {
            this._throws = [];
            this.play('sulk');
            this.say(pick(['Hmph! That was rude.', 'I am NOT talking to you.', 'Only a cookie can fix this.']), 4);
        } else if (this._splat) {
            this.play('splat');
            for (let i = 0; i < 8; i++)
                this.puff('star', between(-50, 50), -14, between(-70, 70), between(-90, -30), {c: '#ffc93c', g: 120, s: between(4, 7)});
        } else if (this._backToBed) {
            this.play(this._backToBed);
        } else if (this._crashed) {
            this.play('dizzy');
            this.say(pick(['Whoa… two of you!', 'Again! Again!']), 2.2);
        } else {
            this.play('hop');
        }
        this._backToBed = null;
    }

    _moveStep(dt) {
        const move = MOVES[this.move];
        this.t += dt;
        move.tick?.(this, this.t, dt);
        if (this.move === 'pester')
            return this._pesterStep(dt);
        if (this.move === 'float')
            return this._flyStep(dt);
        if (this.move === 'rocket')
            return this._rocketStep(dt);
        const done = move.travel ? this._travelStep(dt) : this.t >= this.length;
        if (!done)
            return;
        this.loved = false;
        if (this.move === 'build') {
            this._launch();
            return;
        }
        if (this.move === 'hang') {
            this._fall();
            return;
        }
        if (this.move === 'cookie') {
            this.angry = false;
        } else if (this.move === 'sulk') {
            this.angry = false;
            this.say('Fine. I missed you anyway.', 3);
        }
        if (move.next)
            this.play(move.next);
        else
            this._onFree(this);
    }

    _bedStep(dt) {
        const inBed = this.inBed ||
            ['morning', 'getup'].includes(this.move) && this.t < 1.8;
        const tucked = this.asleep || ['bedtime', 'nap'].includes(this.move) && this.t > 3.7;
        const towards = (value, on, speed) => clamp(value + (on ? dt : -dt) * speed, 0, 1);
        this._bed = this.held || this.air ? 0 : towards(this._bed, inBed, 1.6);
        this._cover = towards(this._cover, tucked, 1.8);
    }

    _makePose() {
        const p = basePose(this.clock);
        const [mx, my] = this.lookAt ?? global.get_pointer();
        const dx = (mx - this.x) / 200, dy = (my - (bounds().floor - this.h - 48 * S)) / 200;
        const far = Math.max(1, Math.hypot(dx, dy));
        p.lx = dx / far;
        p.ly = dy / far;
        p.blink = this.clock > this._blinkAt;
        if (this.held || this.air) {
            const sleepy = this.held && this._backToBed;
            p.eyes = this.angry ? 'angry' : sleepy ? 'shut' : 'wide';
            p.mouth = this.angry ? 'frown' : sleepy ? 'smile' : 'open';
            p.aL = p.aR = 0.85 + Math.sin(this.clock * 16) * 0.1;
            p.dangle = 1;
            p.step = this.clock * 14;
        } else {
            p.at = this.t;
            p.k = Math.min(1, this.t / this.length);
            MOVES[this.move].pose(p, this.t, p.k, this);
        }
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

    // clock is shared, so friends can dance in step.
    tick(dt, clock) {
        this.clock = clock;
        this._gate += dt;
        this._bedStep(dt);
        if (clock > this._blinkAt + 0.16)
            this._blinkAt = clock + between(2, 5);
        this._squash *= Math.exp(-dt * 6);

        if (this._press)
            this._heldStep(dt);
        else if (this.air)
            this._airStep(dt);
        else
            this._moveStep(dt);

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

    _placeBubble(dt, feet) {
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
        const extra = {balloon: 50, juggle: 45, sleep: 24}[p.prop] ?? (this.who === 'pinch' ? 0 : 4) + (p.aboard ? p.lift + 22 : 0);
        let y = feet - (94 * p.grow * Math.max(p.sy, 0.5) + extra) * S - height - 4;
        if (y < top)
            y = feet + 8;
        place(this.bubble, clamp(this.x - width / 2, edgeLeft + 8, edgeRight - 8 - width), y);
    }
}
