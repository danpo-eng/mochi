import type Cairo from 'cairo';
import St from 'gi://St';

import {match} from 'ts-pattern';

import {Character} from '../../core/character.js';
import {clamp, pick} from '../../core/math.js';
import type {Friend, Who} from '../../core/types.js';
import {S, addToDesktop, bounds, place} from '../../desktop/desktop.js';
import {BALL_RADIUS, drawBall} from './ball.js';

const FRIENDS: Friend[] = ['sunny', 'pinch', 'pixel'];
const HELLO: Record<Who, string> = {mochi: '', sunny: 'Hi Mochi!', pinch: 'Snip snap, hello!', pixel: 'Beep boop. Hi!'};
const BYE: Record<Who, string> = {mochi: '', sunny: 'See you soon!', pinch: 'Snip snap, bye!', pixel: 'Beep. Bye!'};
const shuffled = <T>(list: T[]): T[] => list.map((v): [number, T] => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);

function addScenery(width: number, height: number, draw: (cr: Cairo.Context, width: number) => void): St.DrawingArea {
    const actor = new St.DrawingArea({width: Math.ceil(width), height: Math.ceil(height), reactive: false});
    actor.connect('repaint', area => {
        const cr = area.get_context();
        draw(cr, area.get_surface_size()[0]);
        cr.$dispose();
    });
    addToDesktop(actor);
    return actor;
}

// Friends walk in, go through the phases with Mochi, wave and walk out.
type Phase = 'arrive' | 'hello' | 'ball' | 'dance' | 'chase' | 'laugh' | 'goodbye' | 'leave';

const SLOTS = [-62, 62, -190, 190]; // Mochi first, then the friends

// Seconds. Arriving and leaving take as long as the walk does.
const LENGTHS: Record<Phase, number> = {
    arrive: Infinity, hello: 3, ball: 18, dance: 9, chase: 12, laugh: 3, goodbye: 3, leave: Infinity,
};

export class Visit {
    mochi: Character;
    clock: number;
    t = 0;
    done = false;
    phase: Phase = 'arrive';
    middle: number;
    friends: Character[];
    members: Character[];
    _phases: Phase[] = ['hello', ...shuffled<Phase>(['ball', 'dance', 'chase']), 'laugh', 'goodbye', 'leave'];
    _slots = new Map<Character, number>();
    _ball: St.DrawingArea | null = null;
    _from: Character | null = null;
    _to: Character | null = null;
    _k = 0;
    _spin = 0;
    _side = 1;
    _turnAt = 0;

    constructor(mochi: Character) {
        const guests = shuffled(FRIENDS).slice(0, pick([1, 2, 2, 3]));
        this.mochi = mochi;
        this.clock = mochi.clock;
        const {edgeLeft, edgeRight, left, right} = bounds();
        const reach = Math.max(...SLOTS.map(Math.abs)) * S;
        this.middle = clamp(mochi.x, Math.min(left + reach, (left + right) / 2), Math.max(right - reach, (left + right) / 2));
        this.friends = guests.map((who, i) => {
            const fromLeft = SLOTS[i + 1] < 0;
            const friend = new Character(who, fromLeft ? edgeLeft - 70 * S : edgeRight + 70 * S, b => this.assign(b));
            friend.clock = this.clock;
            return friend;
        });
        this.members = [mochi, ...this.friends];
        this.members.forEach((b, i) => this._slots.set(b, SLOTS[i] * S));
        mochi.say(pick(['My friends are here!', 'Friends!!', 'Over here!']), 3);
        this._enter('arrive');
    }

    _next(): void {
        this._enter(this._phases.shift() ?? 'leave');
    }

    _slot(b: Character): number {
        return this._slots.get(b) ?? 0;
    }

    spot(b: Character): number {
        return this.middle + this._slot(b);
    }

    atSpot(b: Character): boolean {
        return b.canAct && Math.abs(b.x - this.spot(b)) < 3;
    }

    // Walks somebody back first if they were dragged or thrown out of place.
    assign(b: Character): void {
        if (!b.canAct || b.angry)
            return;
        match({leaving: this.phase === 'leave' && b.guest, astray: this.phase !== 'chase' && !this.atSpot(b)})
            .with({leaving: true}, () => this._walkOut(b))
            .with({astray: true}, () => b.goTo(this.spot(b), {speed: Math.max(90, Math.abs(b.x - this.spot(b)) / 6)}))
            .otherwise(() => this.act(b));
    }

    _enter(phase: Phase): void {
        this.phase = phase;
        this.t = 0;
        this.enter(phase);
        if (phase === 'goodbye')
            this.friends.slice(0, 2).filter(b => b.canAct).forEach(b => b.say(BYE[b.who], 2.5));
        if (phase === 'leave')
            this.mochi.say(pick(['Bye bye!', 'Come back soon!', 'That was so fun!']), 3);
        this.members.forEach(b => this.assign(b));
    }

    _walkOut(b: Character): void {
        const {edgeLeft, edgeRight} = bounds();
        const left = b.x < this.middle;
        const x = left ? edgeLeft - 75 * S : edgeRight + 75 * S;
        b.goTo(x, {speed: Math.max(90, Math.abs(x - b.x) / 7)});
    }

    // Mochi is upset: everybody goes home early.
    breakUp(): void {
        if (this.phase === 'leave')
            return;
        this._phases = [];
        this._enter('leave');
    }

    tick(dt: number): void {
        this.clock = this.mochi.clock;
        this.t += dt;
        for (const b of this.friends)
            b.tick(dt, this.clock);
        this.play(dt);
        if (this.mochi.angry && this.phase !== 'leave')
            this.breakUp();
        match(this.phase)
            .with('arrive', () => this._arriveStep())
            .with('leave', () => this._leaveStep())
            .otherwise(phase => {
                if (this.t > LENGTHS[phase])
                    this._next();
            });
    }

    _arriveStep(): void {
        if (this.t <= 16 && (this.t <= 2 || !this.members.every(b => this.atSpot(b))))
            return;
        this.friends.slice(0, 2).forEach(b => b.say(HELLO[b.who], 2.5));
        this._next();
    }

    _leaveStep(): void {
        const {edgeLeft, edgeRight} = bounds();
        const gone = (b: Character) => !b.held && (b.x < edgeLeft - 65 * S || b.x > edgeRight + 65 * S || this.t > 40);
        this.friends.filter(gone).forEach(b => b.destroy());
        this.friends = this.friends.filter(b => !gone(b));
        this.members = [this.mochi, ...this.friends];
        this.done = this.friends.length === 0 && this.t > 2;
    }

    get calm(): boolean {
        return this.friends.every(b => b.calm);
    }

    destroy(): void {
        this.friends.forEach(b => b.destroy());
        this.friends = [];
        this.mochi.lookAt = null;
        this._ball?.destroy();
        this._ball = null;
    }

    enter(phase: Phase): void {
        this._ball?.destroy();
        this._ball = null;
        this.members.forEach(b => (b.lookAt = null));
        match(phase)
            .with('ball', () => {
                this._spin = 0;
                this._ball = addScenery(BALL_RADIUS * 2 * S, BALL_RADIUS * 2 * S, (cr, width) => drawBall(cr, width, this._spin));
                this._ball.hide();
                this._from = null;
                this.mochi.say('Catch!', 1.5);
            })
            .with('chase', () => {
                this._side = 1;
                this._turnAt = 0;
                pick(this.friends).say('Can\'t catch me!', 2);
            })
            .with('dance', () => this.mochi.say('Everybody dance!', 2))
            .with('arrive', 'hello', 'laugh', 'goodbye', 'leave', () => {})
            .exhaustive();
    }

    act(b: Character): void {
        match(this.phase)
            .with('chase', () => this._chase(b))
            .with('arrive', 'hello', 'goodbye', () => b.play('wave'))
            .with('ball', () => b.play('ready'))
            .with('dance', () => b.play('groove'))
            .with('laugh', () => b.play('laugh'))
            .with('leave', () => b.play('idle'))
            .exhaustive();
    }

    _chase(b: Character): void {
        // One line running back and forth: the last friend leads, Mochi is last.
        const place = this.members.indexOf(b);
        const {left, right} = bounds();
        const lead = this.middle + this._side * 260 * S;
        b.goTo(clamp(lead + this._side * place * 105 * S, left, right), {speed: 190});
    }

    play(dt: number): void {
        if (this.phase === 'chase' && this.t > this._turnAt) {
            this._turnAt = this.t + 3.6;
            this._side *= -1;
            this.members.filter(b => b.canAct && !b.angry).forEach(b => this._chase(b));
        }
        if (this._ball)
            this._ballStep(dt, this._ball);
    }

    _ballStep(dt: number, ball: St.DrawingArea): void {
        const players = this.members.filter(b => this.atSpot(b));
        if (!this._from || !this._to || !players.includes(this._from) || !players.includes(this._to)) {
            ball.hide();
            if (players.length < 2)
                return;
            this._from = players[0];
            this._to = pick(players.slice(1));
            this._k = 0;
            this._from.play('toss');
        }
        const catcher = this._to;
        const from = this.spot(this._from), to = this.spot(catcher);
        this._k += dt / (0.75 + Math.abs(to - from) / 900);
        if (this._k >= 1) {
            const next = pick(players.filter(b => b !== catcher));
            catcher.play('toss');
            [this._from, this._to, this._k] = [catcher, next, 0];
            return;
        }
        const k = this._k;
        const x = from + (to - from) * k;
        const y = bounds().floor - (88 + 4 * (70 + Math.abs(to - from) * 0.12) * k * (1 - k)) * S;
        this._spin += dt * 7 * Math.sign(to - from);
        ball.show();
        place(ball, x - BALL_RADIUS * S, y - BALL_RADIUS * S);
        ball.queue_repaint();
        this.members.forEach(b => (b.lookAt = [x, y]));
    }
}
