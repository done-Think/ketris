import path from 'node:path'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    ssr: { noExternal: ['next-intl'] },
    test: {
      name: 'integration',
      environment: 'node',
      globals: true,
      include: ['src/**/*.integration.test.ts'],
      globalSetup: ['./src/test/integration-global-setup.ts'],
      env,
      testTimeout: 15_000,
      minWorkers: 1,
      maxWorkers: 4,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        '@modules': path.resolve(__dirname, './src/modules'),
        '@shared': path.resolve(__dirname, './src/shared'),
        '@config': path.resolve(__dirname, './src/config'),
        '@server': path.resolve(__dirname, './src/server'),
        'server-only': path.resolve(__dirname, './src/test/server-only.ts'),
      },
    },
  }
})
