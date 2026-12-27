import {check, sleep} from '../support/checks.js';
import type {World} from '../support/world.js';
import {workArea} from '../support/world.js';

export default async function (world: World): Promise<void> {
    const {x, y, width, height} = workArea();
    const longest = 'I am a really chatty friend with a lot to say today!';
    const mochi = await world.reset();
    const top = height - 100;
    for (const [where, px, h] of [['left', x, 0], ['right', x + width, 0], ['top left', x, top], ['top right', x + width, top]] as [string, number, number][]) {
        mochi.play('hang');
        mochi.length = 60;
        mochi.x = px;
        mochi.h = h;
        mochi.say(longest, 2);
        await sleep(0.4);
        const [bx, by] = mochi.bubble.get_transformed_position();
        const {width: bw, height: bh} = mochi.bubble;
        check(`the bubble fits at the ${where}`, bx >= x && bx + bw <= x + width && by >= y && by + bh <= y + height,
            [bx, by, bw, bh].map(Math.round).join());
    }
}
