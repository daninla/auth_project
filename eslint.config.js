import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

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
            '**/platform/**',
          ],
        },
      ],
    },
  },
  // Frontend: FSD import direction is app > pages > features > entities > services > shared.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  ...[
    ['pages', ['app', 'pages']],
    ['features', ['app', 'pages', 'features']],
    ['entities', ['app', 'pages', 'features', 'entities']],
    ['services', ['app', 'pages', 'features', 'entities', 'services']],
    ['shared', ['app', 'pages', 'features', 'entities', 'services']],
  ].map(([layer, forbidden]) => ({
    files: [`apps/web/src/${layer}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: forbidden.map((name) => `@/${name}/**`),
              message: 'FSD: import only from lower layers.',
            },
            { group: ['../../*'], message: 'Use the public API of another slice.' },
            {
              group: ['@/entities/*/**', '@/services/*/**', '@/features/*/**', '@/pages/*/**'],
              message: 'Import through the slice index.',
            },
            ...(layer === 'services'
              ? [
                  {
                    group: ['react', 'react-dom'],
                    message: 'Services hold requests and query hooks, not UI.',
                  },
                ]
              : []),
            ...(layer === 'services' || layer === 'shared'
              ? []
              : [{ group: ['axios'], message: 'Only services and shared/api talk HTTP.' }]),
          ],
        },
      ],
    },
  })),
);
