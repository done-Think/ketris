// Architecture boundaries enforced at lint time (DTK-274). Every rule is built on the core
// `no-restricted-imports`, so no extra plugin is needed. Tests are exempt: they wire real
// adapters on purpose.
//
// A module exposes what others may call under `src/server/<module>/public/`. Keep the module
// list below in sync with `src/server/`.
const serverModules = [
  'agency-dashboard',
  'agenda',
  'auth',
  'contracts',
  'crm',
  'dashboard',
  'data-import',
  'face_check',
  'financial',
  'instagram',
  'maintenance',
  'marketplace',
  'platform',
  'properties',
  'registration',
  'reviews',
  'security',
  'team',
]

// Whole modules a server module must not depend on, not even through `public/`.
const forbiddenDependencies = {
  // Properties call auth, so auth reacts to a user leaving through UserDeactivationHook, wired
  // in src/server/composition/, instead of importing properties.
  auth: ['properties'],
}

const testGlobs = ['**/tests/**', '**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}']

const severity = {
  modulesToServer: 'error',
  sharedToModules: 'error',
  appToInfrastructure: 'error',
  serverCrossInfrastructure: 'error',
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
            'Do not import another module infrastructure or container. Import from that module public/ folder.',
        },
        ...(forbiddenDependencies[moduleName] ?? []).map((other) => ({
          group: [`@server/${other}`, `@server/${other}/**`],
          message: `${moduleName} must not depend on ${other}. Invert the dependency with a hook wired in src/server/composition/.`,
        })),
      ]),
    },
  })),
]
