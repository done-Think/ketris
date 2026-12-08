// Architecture boundaries enforced at lint time (DTK-274). Every rule is built on the core
// `no-restricted-imports`, so no extra plugin is needed. Tests are exempt: they wire real
// adapters on purpose.
//
// Severity: a rule starts as `warn` while it still has violations to fix and is promoted to
// `error` as soon as the code complies. Keep the lists below in sync with `src/server/`.
const serverModules = [
  'agency-dashboard',
  'agenda',
  'auth',
  'contracts',
  'crm',
  'dashboard',
  'face_check',
  'financial',
  'instagram',
  'maintenance',
  'marketplace',
  'platform',
  'properties',
  'registration',
  'security',
  'team',
]

const testGlobs = ['**/tests/**', '**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}']

const severity = {
  // Already clean: block regressions.
  modulesToServer: 'error',
  sharedToModules: 'error',
  // Still have violations: they are fixed by the `public/` API per module (DTK-275), and these
  // two rules are promoted to `error` in that task.
  appToInfrastructure: 'warn',
  serverCrossInfrastructure: 'warn',
}

const infrastructureGlobs = (moduleName) => [
  `@server/${moduleName}/infrastructure`,
  `@server/${moduleName}/infrastructure/**`,
  `@server/${moduleName}/container`,
]

function restrict(level, patterns) {
  return ['error', 'warn'].includes(level) ? [level, { patterns }] : ['off']
}

export const importBoundaryConfigs = [
  {
    // 1. Client modules read isomorphic rules from `@shared/contracts`, never from the server.
    files: ['src/modules/**/*.{ts,tsx}'],
    ignores: testGlobs,
    rules: {
      'no-restricted-imports': restrict(severity.modulesToServer, [
        {
          group: ['@server', '@server/**', '@/server', '@/server/**'],
          message:
            'Client modules must not import @server. Move pure rules to @shared/contracts/<domain>.',
        },
      ]),
    },
  },
  {
    // 3. Shared code is the lowest layer: it cannot depend on feature modules.
    files: ['src/shared/**/*.{ts,tsx}'],
    ignores: testGlobs,
    rules: {
      'no-restricted-imports': restrict(severity.sharedToModules, [
        {
          group: ['@modules', '@modules/**', '@/modules', '@/modules/**'],
          message: '@shared must not import @modules. Move the shared piece down into @shared.',
        },
      ]),
    },
  },
  {
    // 4. Routes and pages reach the server through application use cases, not through adapters.
    files: ['src/app/**/*.{ts,tsx}'],
    ignores: testGlobs,
    rules: {
      'no-restricted-imports': restrict(severity.appToInfrastructure, [
        {
          group: [
            '@server/db',
            '@server/db/**',
            '@server/*/infrastructure',
            '@server/*/infrastructure/**',
          ],
          message:
            'app/ must not import @server/db or an infrastructure adapter. Go through the module container or use case.',
        },
      ]),
    },
  },
  // 2. A server module must not reach into another module's infrastructure or container.
  ...serverModules.map((moduleName) => ({
    files: [`src/server/${moduleName}/**/*.ts`],
    ignores: testGlobs,
    rules: {
      'no-restricted-imports': restrict(severity.serverCrossInfrastructure, [
        {
          group: serverModules
            .filter((other) => other !== moduleName)
            .flatMap((other) => infrastructureGlobs(other)),
          message:
            'Do not import another module infrastructure or container. Expose what is needed through that module public API.',
        },
      ]),
    },
  })),
]
