import type {Character} from '../../core/character.js';
import {check, sleep, until} from '../../testing/checks.js';
import type {Spot, World} from '../../testing/world.js';
import {middleOf, workArea} from '../../testing/world.js';

export default async function (world: World): Promise<void> {
    const {mouse} = world;
    const landed = (mochi: Character) => until(() => !mochi.air, 8);
    let mochi = await world.reset();
    await mouse.throw(mochi, -350, -250);
    check('a hard throw flies', mochi.air);
    await landed(mochi);
    check('one hard throw is forgiven', !mochi.angry, mochi.move);
    for (let i = 0; i < 2; i++) {
        const {x, width} = workArea();
        mochi.play('idle');
        mochi.x = x + width / 2;
        await sleep(0.2);
        await mouse.throw(mochi, -350, -250);
        await landed(mochi);
    }
    check('three hard throws anger', mochi.angry && mochi.move === 'sulk', mochi.move);
    await mouse.tap(mochi);
    check('a tap gives a cookie', mochi.move === 'cookie', mochi.move);
    check('the cookie is forgiveness', await until(() => !mochi.angry, 8));

    mochi = await world.reset();
    const {x, y, width, height} = workArea();
    const spot: Spot = [x + width * 0.35, y + height * 0.5];
    mouse.move(...spot);
    world.extension.start('pester');
    let nearest = Infinity;
    for (let i = 0; i < 120; i++) {
        await sleep(0.05);
        const [mx, my] = middleOf(mochi);
        nearest = Math.min(nearest, Math.hypot(mx - spot[0], my - spot[1]));
    }
    check('pestering never covers the pointer', nearest > 70, `${Math.round(nearest)} px`);
    await mouse.tap(mochi);
    check('a tap ends pestering', mochi.move === 'float', mochi.move);
    await until(() => mochi.h === 0, 15);

    mochi = await world.reset();
    world.extension.start('pester');
    await sleep(3);
    await mouse.throw(mochi, 350, -150);
    await landed(mochi);
    check('a hard throw while pestering angers', mochi.angry, mochi.move);
    mochi.t = mochi.length - 0.1;
    check('anger fades alone', await until(() => !mochi.angry, 2));
}
