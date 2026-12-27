import {configure, works} from '../testing/screens.js';
import type {World} from '../testing/world.js';

export default async function (world: World): Promise<void> {
    for (const wanted of [2, 1.25, 1]) {
        let scale = 1;
        await configure(([screen]) => {
            scale = screen.scales.reduce((a, b) => Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a);
            return [{x: 0, scale, primary: true, screen}];
        });
        await works(world, `at scale ${scale.toFixed(2)}`);
    }
}
