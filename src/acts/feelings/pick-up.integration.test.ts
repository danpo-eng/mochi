import type {MoveName} from '../../core/types.js';
import {check, sleep, until} from '../../testing/checks.js';
import type {World} from '../../testing/world.js';
import {middleOf, workArea} from '../../testing/world.js';

// Wherever and whenever Mochi is picked up, letting go must always end on the floor.
export default async function (world: World): Promise<void> {
    const {mouse} = world;
    const stuck: string[] = [];
    const starts: Partial<Record<MoveName, number>> = {
        idle: 0, sit: 0, walk: 0, bedtime: 0, night: 0, morning: 0, build: 0, hop: 0, dance: 0, balloon: 0, splat: 0,
        rocket: 200, float: 200, pester: 200, hang: 300,
    };
    for (const [move, height] of Object.entries(starts) as [MoveName, number][]) {
        const mochi = await world.reset();
        const {x, width} = workArea();
        mochi.goal = x + width / 2 + 300;
        mochi._route = [[x + width / 2 + 200, 250]];
        mochi._target = [x + width / 2 + 200, 250];
        mochi._then = null;
        mochi.play(move);
        mochi.length = 60;
        mochi.h = height;
        await sleep(0.3);
        const [px, py] = middleOf(mochi);
        mouse.move(px, py);
        mouse.press();
        await sleep(0.1);
        for (let i = 1; i <= 8; i++) {
            mouse.move(px, py - i * 12);
            await sleep(0.035);
        }
        await sleep(0.4);
        const held = mochi.held;
        mouse.release();
        const down = await until(() => !mochi.held && !mochi.air && mochi.h === 0, 4);
        if (!held || !down)
            stuck.push(`${move}: held ${held}, then ${mochi.move} at ${Math.round(mochi.h)}`);
    }
    check('always falls when let go', stuck.length === 0, stuck.join('; '));

    const mochi = await world.reset('idle');
    mouse.press(); // Away from Mochi: only the pressed button matters here.
    await sleep(0.1);
    for (let i = 0; i < 2; i++) {
        mochi.play(i ? 'idle' : 'night');
        mochi._press = {px: -100, py: -100, x: mochi.x, h: 200};
        mochi._heldStep(0.03);
        mochi._press = null;
        mochi._vx = mochi._vh = 0; // A gentle drop, not a throw.
        mochi._letGo();
    }
    mouse.release();
    await until(() => !mochi.air, 5);
    check('a sleeping Mochi caught twice still goes back to bed', mochi.move === 'bedtime', mochi.move);

    await world.reset('bedtime');
    await mouse.tap(mochi);
    check('a tap does not stop going to bed', mochi.move === 'bedtime' && mochi.bubble.visible, mochi.move);
    await mouse.throw(mochi, 60, -60);
    mouse.move(...world.corner());
    await until(() => !mochi.air, 5);
    check('being picked up does not stop going to bed', mochi.move === 'bedtime', mochi.move);
    await world.reset('idle');
    mochi._backToBed = true;
    mochi._letGo();
    mochi._crashed = true;
    await until(() => !mochi.air, 5);
    check('bumping into a wall does not wake Mochi', mochi.move === 'bedtime', mochi.move);

    await world.reset('rocket');
    mochi.h = 300;
    mochi._tap();
    const height = mochi.h;
    mochi._tap();
    check('a popped rocket does not pop again', mochi.air && mochi.h === height, mochi.h - height);
}
