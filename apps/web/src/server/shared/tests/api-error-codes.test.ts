import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'

import { apiErrorCodes } from '@shared/config/api-error-codes'
import type { ApiErrorCode } from '@shared/types/api-error'
import type { AppError } from '@server/shared/errors'

const sourceRoot = path.resolve(__dirname, '../../..')
const internalCodes = new Set(['DELIVERY_FAILED', 'DELIVERY_TIMEOUT'])

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(folder, entry.name)
    if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(fullPath)
    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [fullPath] : []
  })
}

describe('API error codes', () => {
  it('types every AppError code with the shared catalog', () => {
    expectTypeOf<AppError['code']>().toEqualTypeOf<ApiErrorCode>()
  })

  it('lists each code once', () => {
    expect(new Set(apiErrorCodes).size).toBe(apiErrorCodes.length)
  })

  it('covers every code literal the server and the proxy send', () => {
    const files = [
      ...sourceFiles(path.join(sourceRoot, 'server')),
      ...sourceFiles(path.join(sourceRoot, 'app', 'api')),
      path.join(sourceRoot, 'proxy.ts'),
    ]
    const known = new Set<string>(apiErrorCodes)
    const missing = files.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\bcode: '([A-Z][A-Z0-9_]+)'/g)]
        .map((match) => match[1])
        .filter((code) => !known.has(code) && !internalCodes.has(code))
        .map((code) => `${path.relative(sourceRoot, file)}: ${code}`),
    )

    expect(missing).toEqual([])
  })
})
