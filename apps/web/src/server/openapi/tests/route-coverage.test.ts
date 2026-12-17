import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { generateOpenApiDocument } from '../registry'

const apiRoot = path.resolve(__dirname, '../../../app/api')
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const

/** Rotas que ficam fora do Swagger de propósito. Toda nova exceção precisa de um motivo. */
const INTENTIONALLY_UNDOCUMENTED: Record<string, string> = {
  'GET /auth/{nextauth}': 'Rotas internas do NextAuth (csrf, session, callback, signout).',
  'POST /auth/{nextauth}': 'Rotas internas do NextAuth (csrf, session, callback, signout).',
  'GET /docs': 'Swagger UI.',
  'GET /docs/openapi.json': 'O próprio documento OpenAPI.',
  'GET /docs/assets/{path}': 'Arquivos estáticos do Swagger UI.',
  'POST /security/csp-report':
    'Coleta automática de relatórios CSP do navegador, fora do contrato da API de negócio.',
  'POST /platform/admins': 'Criação de platform admin fora da doc pública (spec 003, FR-005).',
  'POST /platform/tenants/{id}/admins': 'Criação de admin de tenant fora da doc pública (FR-005).',
  'GET /cron/instagram': 'Job agendado autenticado por CRON_SECRET, não é cliente da API.',
  'GET /cron/contracts': 'Job agendado autenticado por CRON_SECRET, não é cliente da API.',
  'GET /internal/face_check/analysis': 'Worker do GitHub Actions autenticado por segredo próprio.',
  'GET /internal/face_check/cleanup': 'Worker do GitHub Actions autenticado por segredo próprio.',
  'GET /internal/face_check/invitations':
    'Worker do GitHub Actions autenticado por segredo próprio.',
  'GET /internal/platform/billing': 'Worker do GitHub Actions autenticado por segredo próprio.',
}

function routeFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) return entry.name === 'tests' ? [] : routeFiles(file)
    return entry.name === 'route.ts' ? [file] : []
  })
}

function exportedMethods(source: string): string[] {
  return METHODS.filter((method) =>
    new RegExp(
      `export\\s+(?:async\\s+)?(?:function|const)\\s+${method}\\b|export\\s*\\{[^}]*\\b${method}\\b[^}]*\\}`,
    ).test(source),
  )
}

function toOpenApiPath(file: string): string {
  return path
    .relative(apiRoot, path.dirname(file))
    .split(path.sep)
    .map((segment) => segment.replace(/^\[\.\.\.(.+)\]$/, '{$1}').replace(/^\[(.+)\]$/, '{$1}'))
    .reduce((pathname, segment) => `${pathname}/${segment}`, '')
}

const normalize = (operation: string) => operation.replace(/\{[^}]+\}/g, '{}')

describe('cobertura do OpenAPI', () => {
  const document = generateOpenApiDocument()
  const documented = new Set(
    Object.entries(document.paths).flatMap(([pathname, item]) =>
      METHODS.filter((method) => item?.[method.toLowerCase() as 'get']).map((method) =>
        normalize(`${method} ${pathname}`),
      ),
    ),
  )
  const implemented = routeFiles(apiRoot).flatMap((file) =>
    exportedMethods(readFileSync(file, 'utf8')).map((method) => `${method} ${toOpenApiPath(file)}`),
  )

  it('documenta cada método HTTP implementado, exceto as exceções justificadas', () => {
    const missing = implemented.filter(
      (operation) =>
        !(operation in INTENTIONALLY_UNDOCUMENTED) && !documented.has(normalize(operation)),
    )
    expect(missing).toEqual([])
  })

  it('não documenta rotas inexistentes nem mantém exceções obsoletas', () => {
    const implementedSet = new Set(implemented.map(normalize))
    expect([...documented].filter((operation) => !implementedSet.has(operation))).toEqual([])
    expect(
      Object.keys(INTENTIONALLY_UNDOCUMENTED).filter(
        (operation) => !implemented.includes(operation),
      ),
    ).toEqual([])
  })

  it('padroniza operationId, segurança e respostas de erro', () => {
    const ids = new Set<string>()
    for (const [pathname, item] of Object.entries(document.paths))
      for (const method of METHODS) {
        const operation = item?.[method.toLowerCase() as 'get']
        if (!operation) continue
        const label = `${method} ${pathname}`
        expect(operation.operationId, label).toMatch(/^[a-z][A-Za-z0-9]+$/)
        expect(ids.has(operation.operationId!), `${label} operationId duplicado`).toBe(false)
        ids.add(operation.operationId!)
        expect(operation.security, label).toBeDefined()
        expect(operation.tags?.length, label).toBeGreaterThan(0)
        expect(operation.summary, label).toBeTruthy()
        const responses = operation.responses as Record<string, { content?: unknown }>
        if (operation.security?.some((requirement) => 'bearerAuth' in requirement))
          expect(responses['401'], `${label} sem 401`).toBeDefined()
        if (!pathname.includes('/media/'))
          for (const [status, response] of Object.entries(responses))
            if (Number(status) >= 400)
              expect(response.content, `${label} ${status} sem ErrorResponse`).toBeDefined()
      }
  })
})
