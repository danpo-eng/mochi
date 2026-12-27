import type {Habit} from './types.js';

// Make it yours. Log out and back in after a change.
export const NAME = '';         // your name for greetings; empty = first name from your user account
export const BODY_WIDTH = 80;   // Mochi's size in pixels

// Waits in minutes, picked at random between the two numbers.
export const PESTER_MINUTES: [number, number] = [30, 60]; // hovers near your pointer wanting attention
export const VISIT_MINUTES: [number, number] = [30, 50];  // friends come to play
export const CAMP_MINUTES: [number, number] = [20, 40];   // a campfire with friends

export const SULK_SECONDS = 90; // calms down alone after this, if there is no cookie
export const HARD_THROW = 1100; // pixels per second

export const NAP_SECONDS: [number, number] = [30, 60];    // Mochi wakes up at a random moment between these

// How often each thing gets picked. Sitting and napping also last the longest.
export const HABITS: Record<Habit, number> = {sit: 34, nap: 11, walk: 25, idle: 13, trick: 15, fly: 2};

export const PHRASES = [
    'You\'ve got this!',
    'Time for some water?',
    'You make this desk a nicer place.',
    'Nice work today.',
    'Stretch break?',
    'Just passing through~',
];
