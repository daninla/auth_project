import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/generated/**',
      '**/node_modules/**',
      '.claude/**',
      '.dev-outbox/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node } } },
  {
    // Domain and application layers stay framework-free.
    files: ['apps/api/src/modules/*/{domain,application}/**/*.ts', 'apps/api/src/common/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@nestjs/*',
            '@prisma/*',
            'express',
            '**/generated/**',
            '**/infrastructure/**',
            '**/presentation/**',
          ],
        },
      ],
    },
  },
);
