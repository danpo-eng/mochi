import type {Move, MoveName, SpotTrick, TravelTrick, Trick} from '../core/types.js';
import {FEELINGS} from './feelings/feelings.js';
import {TOGETHER} from './friends/together.js';

import {PESTER} from './pester/pester.js';
import {ROCKET} from './rocket/rocket.js';
import {BALL} from './sit/ball.js';
import {CARVING} from './sit/carving.js';
import {SIT} from './sit/sit.js';
import {SLEEP} from './sleep/sleep.js';
import {STUNTS} from './tricks/stunts.js';
import {TRICK_MOVES} from './tricks/tricks.js';
import {WALK} from './walk/walk.js';

export const MOVES: Record<MoveName, Move> = {
    ...SIT, ...BALL, ...CARVING, ...SLEEP, ...WALK, ...ROCKET, ...PESTER, ...FEELINGS, ...TOGETHER, ...TRICK_MOVES, ...STUNTS,
};

const SPOT_TRICKS: SpotTrick[] = [
    'dance', 'hug', 'kind', 'joke', 'sneeze', 'trip', 'juggle', 'flip', 'party', 'balloon', 'bubbles', 'rainbow',
];

// These three need to get somewhere first, see character.ts.
const TRAVEL_TRICKS: TravelTrick[] = ['hang', 'peek', 'skate'];
export const TRICKS: Trick[] = [...SPOT_TRICKS, ...TRAVEL_TRICKS];
export const isTrick = (name: string): name is Trick => TRICKS.some(trick => trick === name);
export const isTravelTrick = (name: Trick): name is TravelTrick => TRAVEL_TRICKS.some(trick => trick === name);
