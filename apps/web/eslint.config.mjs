import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier/flat'
import { importBoundaryConfigs } from './eslint.boundaries.mjs'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    settings: {
      next: {
        rootDir: 'apps/web/',
      },
    },
    rules: {
      'no-unused-vars': 'off',
      '@next/next/no-html-link-for-pages': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'react-hooks/immutability': 'warn',
      'react-hooks/incompatible-library': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // Test helpers wire react-hook-form and effects to exercise components; the rules target
    // production code, where each exception is justified in place.
    files: ['**/tests/**', '**/*.test.{ts,tsx}'],
    rules: {
      'react-hooks/incompatible-library': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  ...importBoundaryConfigs,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'public/face_check/pdf/**']),
])

export default eslintConfig
