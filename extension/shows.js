import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Character, S, bounds, place} from './character.js';
import {BALL, FIRE, SCENE, TENT, drawBall, drawFire, drawTent} from './draw.js';
import {between, clamp, pick} from './moves.js';

const FRIENDS = ['sunny', 'pinch', 'pixel'];
const HELLO = {sunny: 'Hi Mochi!', pinch: 'Snip snap, hello!', pixel: 'Beep boop. Hi!'};
const BYE = {sunny: 'See you soon!', pinch: 'Snip snap, bye!', pixel: 'Beep. Bye!'};
const STORIES = [
    'Once there was a very brave snail…',
    'And THEN the moon sneezed!',
    'This marshmallow is my best friend.',
    'I can see a star shaped like us.',
    'Do crabs snore? Asking for a friend.',
    'Best. Trip. Ever.',
];
const shuffled = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);

function addScenery(width, height, draw) {
    const actor = new St.DrawingArea({width: Math.ceil(width), height: Math.ceil(height), reactive: false});
    actor.connect('repaint', area => {
        const cr = area.get_context();
        draw(cr, area.get_surface_size()[0]);
        cr.$dispose();
    });
    Main.layoutManager.addChrome(actor, {trackFullscreen: true});
    return actor;
}

// Friends walk in, go through the phases with Mochi, wave and walk out.
class Show {
    constructor(mochi, guests, slots, phases) {
        this.mochi = mochi;
        this.clock = mochi.clock;
        this.done = false;
        this._phases = ['arrive', ...phases, 'goodbye', 'leave'];
        this._slots = new Map();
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
        this._enter(this._phases.shift());
    }

    spot(b) {
        return this.middle + this._slots.get(b);
    }

    atSpot(b) {
        return b.canAct && Math.abs(b.x - this.spot(b)) < 3;
    }

    // Walks somebody back first if they were dragged or thrown out of place.
    assign(b) {
        if (!b.canAct || b.angry)
            return;
        if (this.phase === 'leave' && b.guest)
            this._walkOut(b);
        else if (this.phase !== 'chase' && !this.atSpot(b))
            b.goTo(this.spot(b), {speed: Math.max(90, Math.abs(b.x - this.spot(b)) / 6)});
        else
            this.act(b);
    }

    act(b) {
        b.play(this.phase === 'goodbye' || this.phase === 'arrive' ? 'wave' : 'idle');
    }

    _enter(phase) {
        this.phase = phase;
        this.t = 0;
        this.enter?.(phase);
        if (phase === 'goodbye')
            this.friends.forEach((b, i) => b.canAct && i < 2 && b.say(BYE[b.who], 2.5));
        if (phase === 'leave')
            this.mochi.say(pick(['Bye bye!', 'Come back soon!', 'That was so fun!']), 3);
        this.members.forEach(b => this.assign(b));
    }

    _walkOut(b) {
        const {edgeLeft, edgeRight} = bounds();
        const left = b.x < this.middle;
        const x = left ? edgeLeft - 75 * S : edgeRight + 75 * S;
        b.goTo(x, {speed: Math.max(90, Math.abs(x - b.x) / 7)});
    }

    // Mochi is upset: everybody goes home early.
    breakUp() {
        if (this.phase === 'leave')
            return;
        this._phases = [];
        this._enter('leave');
    }

    tick(dt) {
        this.clock = this.mochi.clock;
        this.t += dt;
        for (const b of this.friends)
            b.tick(dt, this.clock);
        this.play?.(dt);
        if (this.mochi.angry && this.phase !== 'leave')
            this.breakUp();
        if (this.phase === 'arrive') {
            if (this.t > 16 || this.t > 2 && this.members.every(b => this.atSpot(b))) {
                this.friends.forEach((b, i) => i < 2 && b.say(HELLO[b.who], 2.5));
                this._enter(this._phases.shift());
            }
        } else if (this.phase === 'leave') {
            const {edgeLeft, edgeRight} = bounds();
            const gone = b => !b.held && (b.x < edgeLeft - 65 * S || b.x > edgeRight + 65 * S || this.t > 40);
            for (const b of this.friends.filter(gone))
                b.destroy();
            this.friends = this.friends.filter(b => !gone(b));
            this.members = [this.mochi, ...this.friends];
            this.done = this.friends.length === 0 && this.t > 2;
        } else if (this.t > this.lengths[this.phase]) {
            this._enter(this._phases.shift());
        }
    }

    get calm() {
        return this.friends.every(b => b.calm);
    }

    destroy() {
        this.friends.forEach(b => b.destroy());
        this.friends = [];
        this.mochi.lookAt = null;
    }
}

export class Visit extends Show {
    lengths = {hello: 3, ball: 18, dance: 9, chase: 12, laugh: 3, goodbye: 3};

    constructor(mochi) {
        const guests = shuffled(FRIENDS).slice(0, pick([1, 2, 2, 3]));
        super(mochi, guests, [-62, 62, -190, 190], ['hello', ...shuffled(['ball', 'dance', 'chase']), 'laugh']);
    }

    enter(phase) {
        this._ball?.destroy();
        this._ball = null;
        this.members.forEach(b => (b.lookAt = null));
        if (phase === 'ball') {
            this._spin = 0;
            this._ball = addScenery(BALL * 2 * S, BALL * 2 * S, (cr, width) => drawBall(cr, width, this._spin));
            this._ball.hide();
            this._from = null;
            this.mochi.say('Catch!', 1.5);
        } else if (phase === 'chase') {
            this._side = 1;
            this._turnAt = 0;
            pick(this.friends).say('Can\'t catch me!', 2);
        } else if (phase === 'dance') {
            this.mochi.say('Everybody dance!', 2);
        }
    }

    act(b) {
        const moves = {hello: 'wave', ball: 'ready', dance: 'groove', laugh: 'laugh'};
        if (this.phase === 'chase')
            this._chase(b);
        else if (moves[this.phase])
            b.play(moves[this.phase]);
        else
            super.act(b);
    }

    _chase(b) {
        // One line running back and forth: the last friend leads, Mochi is last.
        const place = this.members.indexOf(b);
        const {left, right} = bounds();
        const lead = this.middle + this._side * 260 * S;
        b.goTo(clamp(lead + this._side * place * 105 * S, left, right), {speed: 190});
    }

    play(dt) {
        if (this.phase === 'chase' && this.t > this._turnAt) {
            this._turnAt = this.t + 3.6;
            this._side *= -1;
            this.members.filter(b => b.canAct && !b.angry).forEach(b => this._chase(b));
        }
        if (this._ball)
            this._ballStep(dt);
    }

    _ballStep(dt) {
        const players = this.members.filter(b => this.atSpot(b));
        if (!this._from || !players.includes(this._from) || !players.includes(this._to)) {
            this._ball.hide();
            if (players.length < 2)
                return;
            this._from = players[0];
            this._to = pick(players.slice(1));
            this._k = 0;
            this._from.play('toss');
        }
        const from = this.spot(this._from), to = this.spot(this._to);
        this._k += dt / (0.75 + Math.abs(to - from) / 900);
        if (this._k >= 1) {
            const next = pick(players.filter(b => b !== this._to));
            this._to.play('toss');
            [this._from, this._to, this._k] = [this._to, next, 0];
            return;
        }
        const k = this._k;
        const x = from + (to - from) * k;
        const y = bounds().floor - (88 + 4 * (70 + Math.abs(to - from) * 0.12) * k * (1 - k)) * S;
        this._spin += dt * 7 * Math.sign(to - from);
        this._ball.show();
        place(this._ball, x - BALL * S, y - BALL * S);
        this._ball.queue_repaint();
        this.members.forEach(b => (b.lookAt = [x, y]));
    }

    destroy() {
        super.destroy();
        this._ball?.destroy();
        this._ball = null;
    }
}

export class Camp extends Show {
    lengths = {build: 3, roast: 40, sleep: 45, wake: 3, pack: 3, goodbye: 3};

    constructor(mochi) {
        super(mochi, shuffled(FRIENDS).slice(0, pick([1, 2, 2])), [-106, 106, 212], ['build', 'roast', 'sleep', 'wake', 'pack']);
        // Leave room for the tent, which stands on the left.
        const {edgeLeft, edgeRight} = bounds();
        if (edgeRight - edgeLeft > SCENE.half * 2 * S)
            this.middle = clamp(this.middle, edgeLeft + SCENE.half * S, edgeRight - SCENE.half * S);
        this._grow = 0;
        this._fire = 1;
        this._sayAgain = 5;
        this.members.forEach(b => this.assign(b));
        [this._tent, this._campfire] = [[TENT, drawTent], [FIRE, drawFire]].map(([size, draw]) =>
            addScenery(size.half * 2 * S, (size.above + size.below) * S, (cr, width) => {
                if (this._grow > 0.01)
                    draw(cr, width, {grow: this._grow, fire: this._fire, t: this.clock});
            }));
        for (const actor of [this._tent, this._campfire]) {
            actor.hide();
            Main.layoutManager.uiGroup.set_child_below_sibling(actor, mochi.canvas);
        }
        this._flagAt = 0;
    }

    enter(phase) {
        const lines = {build: 'Camping time!', sleep: 'Good night, everyone.', wake: 'Good morning!', pack: 'Pack it up!'};
        if (lines[phase])
            this.mochi.say(lines[phase], 2.5);
    }

    act(b) {
        const atFire = Math.abs(this._slots.get(b)) < 150 * S;
        const moves = {
            build: 'ready', roast: atFire ? 'roast' : 'campsit', sleep: 'campsleep', wake: 'stretch', pack: 'ready',
        };
        b.dir = b === this.mochi ? 1 : -1;
        if (moves[this.phase])
            b.play(moves[this.phase]);
        else
            super.act(b);
    }

    play(dt) {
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

    destroy() {
        super.destroy();
        this._tent.destroy();
        this._campfire.destroy();
    }
}
