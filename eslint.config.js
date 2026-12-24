import js from '@eslint/js';
import ts from 'typescript-eslint';

// The rules of the game must run without any engine or browser, so that the game can be ported (docs/architecture.md).
const ENGINE = ['three', 'three/*', 'three-mesh-bvh', 'meshoptimizer'];
const BROWSER = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'location', 'performance', 'requestAnimationFrame', 'setTimeout', 'setInterval', 'fetch', 'addEventListener', 'matchMedia', 'Date', 'AudioContext', 'OfflineAudioContext'];
const core = (...layers) => ({
  'no-restricted-imports': ['error', { patterns: [
    { group: ENGINE, message: 'Rules do not know the engine. Put this in src/render.' },
    { group: layers.map((l) => `**/${l}/**`), message: 'Layers only import from the layers below them: sim < game < render, audio, input.' },
  ] }],
  'no-restricted-globals': ['error', ...BROWSER.map((name) => ({ name, message: 'Rules do not know the browser. Pass it in through an interface.' }))],
  'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Use Rng, so that a game can be repeated from its seed.' }],
});

export default ts.config(js.configs.recommended, ...ts.configs.strict, {
  rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
}, {
  files: ['src/sim/**/*.ts'], ignores: ['**/*.test.ts', '**/*fixtures.ts'],
  rules: core('game', 'render', 'audio', 'input', 'ui'),
}, {
  files: ['src/game/**/*.ts'], ignores: ['**/*.test.ts'],
  rules: core('render', 'audio', 'input', 'ui'),
});
