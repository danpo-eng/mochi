import type {MoveName, Pose} from '../../types.js';
import {check, screenshot, sleep} from '../support/checks.js';
import type {World} from '../support/world.js';
import {load, workArea} from '../support/world.js';

const STEP = 0.05;
const LONGEST = 100; // seconds. Only the night lasts longer, until morning.
const PHOTOS: MoveName[] = ['sit', 'ball', 'carve', 'hug', 'balloon', 'sulk'];

const broken = (pose: Pose): string[] =>
    Object.entries(pose).filter(([, value]) => typeof value === 'number' && !Number.isFinite(value)).map(([name]) => name);

// What has to be true for every move, so a new one is tested without writing anything here.
export default async function (world: World): Promise<void> {
    const {MOVES} = await load('moves');
    const problems: string[] = [];
    for (const name of Object.keys(MOVES) as MoveName[]) {
        const mochi = await world.reset();
        const {x, width} = workArea();
        const middle = x + width / 2;
        mochi.goal = middle + 100;
        mochi._route = [[middle, 0]];
        mochi._target = [middle, 300];
        mochi._then = null;
        mochi.play(name);
        // Long enough on screen to be drawn. A mistake in the drawing ends up in GNOME's log, which run.sh reads.
        await sleep(0.3);
        if (PHOTOS.includes(name))
            await screenshot(`move-${name}`, Math.round(mochi.x - 130), Math.round(global.stage.height - 230), 260, 230);

        // The rest goes in fast forward.
        let seconds = 0;
        for (; mochi.move === name && seconds < LONGEST; seconds += STEP) {
            mochi.tick(STEP, mochi.clock + STEP);
            const wrong = broken(mochi.pose);
            if (wrong.length || mochi.x < x || mochi.x > x + width) {
                problems.push(`${name} after ${seconds.toFixed(1)} s: ${wrong.join() || 'left the screen'}`);
                break;
            }
        }
        if (name !== 'night' && seconds >= LONGEST)
            problems.push(`${name} never ends`);
    }
    check('every move works from start to end', problems.length === 0, problems.join('; '));
}
