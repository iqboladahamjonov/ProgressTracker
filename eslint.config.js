import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const node = { console: 'readonly', process: 'readonly', Buffer: 'readonly', URL: 'readonly' };

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '_upstream/**', 'openspec/**', '.claude/**', '.tmp/**', '*.zip'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // TypeScript resolves globals itself (DOM, chrome); no-undef only produces false positives there.
  { files: ['**/*.ts', '**/*.tsx'], rules: { 'no-undef': 'off' } },
  { files: ['scripts/**/*.mjs', 'eslint.config.js'], languageOptions: { globals: node } },
);
