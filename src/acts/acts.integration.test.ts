import type {MoveName} from '../core/types.js';
import {check, screenshot, sleep} from '../testing/checks.js';
import type {World} from '../testing/world.js';
import {load, workArea} from '../testing/world.js';

const STEP = 0.05;
const LONGEST = 100; // seconds. Only the night lasts longer, until morning.
const PHOTOS: MoveName[] = ['sit', 'ball', 'carve', 'hug', 'balloon', 'sulk'];

// The unit test checks the numbers. This one checks that GNOME shows every move, and that each one ends.
export default async function (world: World): Promise<void> {
    const {MOVES} = await load('acts/index');
    const endless: string[] = [];
    for (const name of Object.keys(MOVES) as MoveName[]) {
        const mochi = await world.reset();
        const {x, width} = workArea();
        const middle = x + width / 2;
        mochi.goal = middle + 100;
        mochi._route = [[middle, 0]];
        mochi._target = [middle, 300];
        mochi._then = null;
        mochi.play(name);
        // Long enough to be drawn. A mistake ends up in GNOME's log, which run.sh reads.
        await sleep(0.3);
        if (PHOTOS.includes(name))
            await screenshot(`move-${name}`, Math.round(mochi.x - 130), Math.round(global.stage.height - 230), 260, 230);
        // The rest goes in fast forward. Mochi may choose the same move again, and then its time starts over.
        let seconds = 0;
        for (let before = -1; mochi.move === name && mochi.t > before && seconds < LONGEST; seconds += STEP) {
            before = mochi.t;
            mochi.tick(STEP, mochi.clock + STEP);
        }
        if (name !== 'night' && seconds >= LONGEST)
            endless.push(name);
    }
    check('every move is shown and comes to an end', endless.length === 0, endless.join());
}
