// @vitest-environment node
import path from 'node:path'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const webRoot = path.resolve(__dirname, '../../..')

const eslint = new ESLint({
  cwd: webRoot,
  overrideConfigFile: path.join(webRoot, 'eslint.config.mjs'),
})

async function boundaryMessages(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: path.join(webRoot, filePath) })
  return result.messages.filter((message) => message.ruleId === 'no-restricted-imports')
}

describe('import boundaries', () => {
  it('forbids client modules from importing @server (error)', async () => {
    const messages = await boundaryMessages(
      'src/modules/crm/components/example.tsx',
      "import { x } from '@server/crm/domain/opportunity-status'\nexport const y = x\n",
    )

    expect(messages).toHaveLength(1)
    expect(messages[0].severity).toBe(2)
  })

  it('allows client modules to import @shared/contracts', async () => {
    const messages = await boundaryMessages(
      'src/modules/crm/components/example.tsx',
      "import { x } from '@shared/contracts/crm/opportunity-status'\nexport const y = x\n",
    )

    expect(messages).toHaveLength(0)
  })

  it('forbids @shared from importing @modules (error)', async () => {
    const messages = await boundaryMessages(
      'src/shared/lib/example.ts',
      "import { x } from '@modules/crm/utils/money'\nexport const y = x\n",
    )

    expect(messages).toHaveLength(1)
    expect(messages[0].severity).toBe(2)
  })

  it('forbids app/ importing @server/db or an infrastructure adapter', async () => {
    const db = await boundaryMessages(
      'src/app/api/example/route.ts',
      "import { prisma } from '@server/db'\nexport const y = prisma\n",
    )
    const adapter = await boundaryMessages(
      'src/app/api/example/route.ts',
      "import { x } from '@server/marketplace/infrastructure/prisma-sitemap.reader'\nexport const y = x\n",
    )

    expect(db).toHaveLength(1)
    expect(adapter).toHaveLength(1)
    expect(db[0].severity).toBe(2)
  })

  it('forbids a server module importing the infrastructure or container of another module', async () => {
    const infrastructure = await boundaryMessages(
      'src/server/team/application/example.ts',
      "import { x } from '@server/auth/infrastructure/prisma-user.repository'\nexport const y = x\n",
    )
    const container = await boundaryMessages(
      'src/server/team/application/example.ts',
      "import { x } from '@server/properties/container'\nexport const y = x\n",
    )

    expect(infrastructure).toHaveLength(1)
    expect(container).toHaveLength(1)
    expect(infrastructure[0].severity).toBe(2)
  })

  it('forbids auth from depending on properties even through public/', async () => {
    const messages = await boundaryMessages(
      'src/server/auth/infrastructure/example.ts',
      "import { x } from '@server/properties/public/property-access'\nexport const y = x\n",
    )

    expect(messages).toHaveLength(1)
    expect(messages[0].severity).toBe(2)
  })

  it('allows a server module to import the public/ folder of another module', async () => {
    const messages = await boundaryMessages(
      'src/server/team/infrastructure/example.ts',
      "import { x } from '@server/properties/public/property-access'\nexport const y = x\n",
    )

    expect(messages).toHaveLength(0)
  })

  it('allows a server module to import its own infrastructure and shared code', async () => {
    const own = await boundaryMessages(
      'src/server/team/application/example.ts',
      "import { x } from '@server/team/infrastructure/prisma-team.repository'\nexport const y = x\n",
    )
    const shared = await boundaryMessages(
      'src/server/team/application/example.ts',
      "import { x } from '@server/shared/errors'\nexport const y = x\n",
    )

    expect(own).toHaveLength(0)
    expect(shared).toHaveLength(0)
  })

  it('does not apply the boundaries to tests', async () => {
    const messages = await boundaryMessages(
      'src/server/team/tests/example.test.ts',
      "import { x } from '@server/auth/infrastructure/prisma-user.repository'\nexport const y = x\n",
    )

    expect(messages).toHaveLength(0)
  })
})
