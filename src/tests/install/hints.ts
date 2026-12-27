import {check, until} from '../support/checks.js';
import type {World} from '../support/world.js';

// Nobody reacts to the hints, so Mochi gives up teaching after a while.
export default async function (world: World): Promise<void> {
    check('stops teaching after a while', await until(() => world.extension.config.isNew === false, 40));
}
