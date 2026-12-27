import {check, screenshot, sleep, until} from '../../testing/checks.js';
import type {World} from '../../testing/world.js';

export default async function (world: World): Promise<void> {
    const mochi = await world.reset('carve');
    mochi.length = 22;
    check('starts with a block of wood', mochi.pose.sit && mochi.pose.made < 0.1, mochi.pose.made);
    mochi.t = 8;
    await sleep(0.3);
    const picture = (name: string) => {
        const [x, y] = mochi.canvas.get_transformed_position().map(Math.round);
        return screenshot(name, x, y - 40, mochi.canvas.width, mochi.canvas.height + 40);
    };
    await picture('carving');
    mochi.t = 15.9;
    check('shows the finished figure', await until(() => mochi.pose.made === 1 && mochi.bubble.visible, 3), mochi.bubble.text);
    await sleep(0.6);
    await picture('carving-done');
    mochi.t = mochi.length;
    // Mochi may like it so much that the next thing is another figure.
    check('then goes on with the day', await until(() => mochi.move !== 'carve' || mochi.pose.made < 0.5, 2), mochi.move);
}
