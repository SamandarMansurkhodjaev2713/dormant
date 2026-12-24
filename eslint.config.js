import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist', 'node_modules', '.work', 'art', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...ts.configs.strict,
  {
    files: ['scripts/**'],
    languageOptions: {
      globals: {
        document: 'readonly',
        URL: 'readonly',
        location: 'readonly',
        OffscreenCanvas: 'readonly',
        OfflineAudioContext: 'readonly',
        window: 'readonly',
        createImageBitmap: 'readonly',
        fetch: 'readonly',
        btoa: 'readonly',
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
      },
    },
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
);
