import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import type {EventName} from '../../core/types.js';
import {check, screenshot, sleep, until} from '../../testing/checks.js';
import type {World} from '../../testing/world.js';
import {workArea} from '../../testing/world.js';

export default async function (world: World): Promise<void> {
    const actors = () => Main.layoutManager.uiGroup.get_n_children();
    const before = actors();
    for (const [kind, phases] of [
        ['visit', ['arrive', 'hello', 'ball', 'dance', 'chase', 'laugh', 'goodbye', 'leave']],
    ] as [EventName, string[]][]) {
        await world.reset();
        world.extension.start(kind);
        const {show} = world.extension;
        const seen = new Set<string>();
        if (!show)
            return check(`${kind} starts`, false);
        const finished = await until(() => {
            seen.add(show.phase);
            if (show.phase === 'ball' && show.t > 5 && !seen.has('photo')) {
                seen.add('photo');
                const {x, width} = workArea();
                const left = Math.max(x, Math.min(x + width - 700, Math.round(show.middle - 350)));
                screenshot(`show-${kind}`, left, global.stage.height - 220, 700, 220).catch(logError);
            }
            return !world.extension.show;
        }, 200);
        check(`${kind} runs to the end`, finished && phases.every(p => seen.has(p)), phases.filter(p => !seen.has(p)).join());
    }
    await world.reset();
    world.extension.start('visit');
    await sleep(6);
    world.mochi.angry = true;
    world.mochi.play('sulk');
    check('anger sends friends home', await until(() => !world.extension.show, 45));
    check('no actors are left behind', actors() === before, `${before} then ${actors()}`);
}
