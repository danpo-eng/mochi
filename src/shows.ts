import type Cairo from 'cairo';
import St from 'gi://St';

import {match} from 'ts-pattern';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Character, S, addToDesktop, bounds, place} from './character.js';
import {BALL, FIRE, SCENE, TENT, drawBall, drawFire, drawTent} from './draw.js';
import {between, clamp, pick} from './moves.js';
import type {Friend, Who} from './types.js';

const FRIENDS: Friend[] = ['sunny', 'pinch', 'pixel'];
const HELLO: Record<Who, string> = {mochi: '', sunny: 'Hi Mochi!', pinch: 'Snip snap, hello!', pixel: 'Beep boop. Hi!'};
const BYE: Record<Who, string> = {mochi: '', sunny: 'See you soon!', pinch: 'Snip snap, bye!', pixel: 'Beep. Bye!'};
const STORIES = [
    'Once there was a very brave snail…',
    'And THEN the moon sneezed!',
    'This marshmallow is my best friend.',
    'I can see a star shaped like us.',
    'Do crabs snore? Asking for a friend.',
    'Best. Trip. Ever.',
];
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
type SharedPhase = 'arrive' | 'goodbye' | 'leave';
type VisitPhase = 'hello' | 'ball' | 'dance' | 'chase' | 'laugh';
type CampPhase = 'build' | 'roast' | 'sleep' | 'wake' | 'pack';

abstract class Show<P extends string> {
    mochi: Character;
    clock: number;
    t = 0;
    done = false;
    phase: P | SharedPhase = 'arrive';
    middle: number;
    friends: Character[];
    members: Character[];
    _phases: (P | SharedPhase)[];
    _slots = new Map<Character, number>();

    // Seconds. Arriving and leaving take as long as the walk does.
    abstract lengths: Record<P | 'goodbye', number>;
    abstract enter(phase: P | SharedPhase): void;
    abstract act(b: Character): void;
    abstract play(dt: number): void;

    constructor(mochi: Character, guests: Friend[], slots: number[], phases: P[]) {
        this.mochi = mochi;
        this.clock = mochi.clock;
        this._phases = [...phases, 'goodbye', 'leave'];
        const {edgeLeft, edgeRight, left, right} = bounds();
        const reach = Math.max(...slots.map(Math.abs)) * S;
        this.middle = clamp(mochi.x, Math.min(left + reach, (left + right) / 2), Math.max(right - reach, (left + right) / 2));
        this.friends = guests.map((who, i) => {
            const fromLeft = slots[i + 1] < 0;
            const friend = new Character(who, fromLeft ? edgeLeft - 70 * S : edgeRight + 70 * S, b => this.assign(b));
            friend.clock = this.clock;
            return friend;
        });
        this.members = [mochi, ...this.friends];
        this.members.forEach((b, i) => this._slots.set(b, slots[i] * S));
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

    _enter(phase: P | SharedPhase): void {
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
        match<P | SharedPhase>(this.phase)
            .with('arrive', () => this._arriveStep())
            .with('leave', () => this._leaveStep())
            .otherwise(phase => {
                if (this.t > this.lengths[phase as P | 'goodbye'])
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
    }
}

export class Visit extends Show<VisitPhase> {
    // The first phase starts before these exist, so they have no value here.
    declare _ball: St.DrawingArea | null;
    _from: Character | null = null;
    _to: Character | null = null;
    _k = 0;
    _spin = 0;
    _side = 1;
    _turnAt = 0;

    lengths = {hello: 3, ball: 18, dance: 9, chase: 12, laugh: 3, goodbye: 3};

    constructor(mochi: Character) {
        const guests = shuffled(FRIENDS).slice(0, pick([1, 2, 2, 3]));
        super(mochi, guests, [-62, 62, -190, 190], ['hello', ...shuffled<VisitPhase>(['ball', 'dance', 'chase']), 'laugh']);
    }

    enter(phase: VisitPhase | SharedPhase): void {
        this._ball?.destroy();
        this._ball = null;
        this.members.forEach(b => (b.lookAt = null));
        match(phase)
            .with('ball', () => {
                this._spin = 0;
                this._ball = addScenery(BALL * 2 * S, BALL * 2 * S, (cr, width) => drawBall(cr, width, this._spin));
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
        place(ball, x - BALL * S, y - BALL * S);
        ball.queue_repaint();
        this.members.forEach(b => (b.lookAt = [x, y]));
    }

    override destroy(): void {
        super.destroy();
        this._ball?.destroy();
        this._ball = null;
    }
}

export class Camp extends Show<CampPhase> {
    lengths = {build: 3, roast: 40, sleep: 45, wake: 3, pack: 3, goodbye: 3};

    _grow = 0;
    _fire = 1;
    _sayAgain = 5;
    _flagAt = 0;
    _tent: St.DrawingArea;
    _campfire: St.DrawingArea;

    constructor(mochi: Character) {
        super(mochi, shuffled(FRIENDS).slice(0, pick([1, 2, 2])), [-106, 106, 212], ['build', 'roast', 'sleep', 'wake', 'pack']);
        // Leave room for the tent, which stands on the left.
        const {edgeLeft, edgeRight} = bounds();
        if (edgeRight - edgeLeft > SCENE.half * 2 * S)
            this.middle = clamp(this.middle, edgeLeft + SCENE.half * S, edgeRight - SCENE.half * S);
        this.members.forEach(b => this.assign(b));
        this._tent = this._addPart(TENT, drawTent);
        this._campfire = this._addPart(FIRE, drawFire);
        for (const actor of [this._tent, this._campfire]) {
            actor.hide();
            Main.layoutManager.uiGroup.set_child_below_sibling(actor, mochi.canvas);
        }
    }

    _addPart(size: {half: number, above: number, below: number}, draw: typeof drawTent): St.DrawingArea {
        return addScenery(size.half * 2 * S, (size.above + size.below) * S, (cr, width) => {
            if (this._grow > 0.01)
                draw(cr, width, {grow: this._grow, fire: this._fire, t: this.clock});
        });
    }

    enter(phase: CampPhase | SharedPhase): void {
        match(phase)
            .with('build', () => this.mochi.say('Camping time!', 2.5))
            .with('sleep', () => this.mochi.say('Good night, everyone.', 2.5))
            .with('wake', () => this.mochi.say('Good morning!', 2.5))
            .with('pack', () => this.mochi.say('Pack it up!', 2.5))
            .with('arrive', 'roast', 'goodbye', 'leave', () => {})
            .exhaustive();
    }

    act(b: Character): void {
        const atFire = Math.abs(this._slot(b)) < 150 * S;
        b.dir = b === this.mochi ? 1 : -1;
        match(this.phase)
            .with('build', 'pack', () => b.play('ready'))
            .with('roast', () => b.play(atFire ? 'roast' : 'campsit'))
            .with('sleep', () => b.play('campsleep'))
            .with('wake', () => b.play('stretch'))
            .with('arrive', 'goodbye', () => b.play('wave'))
            .with('leave', () => b.play('idle'))
            .exhaustive();
    }

    play(dt: number): void {
        const standing = ['build', 'roast', 'sleep', 'wake'].includes(this.phase);
        this._grow = clamp(this._grow + (standing ? dt : -dt) / 1.4, 0, 1);
        this._fire += ((this.phase === 'sleep' ? 0.25 : 1) - this._fire) * Math.min(1, dt);
        this._tent.visible = this._campfire.visible = this._grow > 0;
        const {floor} = bounds();
        place(this._tent, this.middle + (TENT.x - TENT.half) * S, floor - TENT.above * S);
        place(this._campfire, this.middle - FIRE.half * S, floor - FIRE.above * S);
        this._campfire.queue_repaint();
        // Once the tent stands, only its flag moves.
        if (this._grow < 1 || this.clock > this._flagAt) {
            this._flagAt = this.clock + 0.25;
            this._tent.queue_repaint();
        }
        this._sayAgain -= dt;
        if (this.phase === 'roast' && this._sayAgain <= 0) {
            const speakers = this.members.filter(b => this.atSpot(b));
            if (speakers.length)
                pick(speakers).say(pick(STORIES), 3.5);
            this._sayAgain = between(5, 8);
        }
    }

    override destroy(): void {
        super.destroy();
        this._tent.destroy();
        this._campfire.destroy();
    }
}
