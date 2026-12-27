import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vitest/config';

const noGnome = fileURLToPath(new URL('src/testing/no-gnome.ts', import.meta.url));

export default defineConfig({
    test: {include: ['src/**/*.unit.test.ts']},
    resolve: {alias: [{find: /^(gi:\/\/.*|cairo)$/, replacement: noGnome}]},
});
