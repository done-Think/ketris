import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    workspace: './vitest.coverage.workspace.mts',
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'html'],
      include: ['src/**'],
      exclude: [
        '**/*.d.ts',
        '**/tests/**',
        '**/types/**',
        'src/test/**',
        'src/shared/types/generated/**',
        'src/server/openapi/**',
        '**/openapi*.ts',
        '**/page.tsx',
      ],
      thresholds: {
        'src/server/**': { lines: 91, statements: 91, branches: 88, functions: 91 },
        'src/modules/**': { lines: 85, statements: 85, branches: 84, functions: 76 },
      },
    },
  },
})
