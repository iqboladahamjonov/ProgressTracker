import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const node = { console: 'readonly', process: 'readonly', Buffer: 'readonly', URL: 'readonly' };

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '_upstream/**', 'openspec/**', '.claude/**', '.tmp/**', '*.zip', 'firebase/node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // TypeScript resolves globals itself (DOM, chrome); no-undef only produces false positives there.
  { files: ['**/*.ts', '**/*.tsx'], rules: { 'no-undef': 'off' } },
  { files: ['scripts/**/*.mjs', 'eslint.config.js', 'firebase/test/**/*.mjs'], languageOptions: { globals: node } },
  {
    files: ['firebase/hosting/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { window: 'readonly', document: 'readonly', location: 'readonly', history: 'readonly', navigator: 'readonly', URLSearchParams: 'readonly' },
    },
  },
);
