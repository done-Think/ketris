import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const sourceRoot = path.resolve(__dirname, '../../..')
const scannedFolders = ['app', 'modules', 'shared']

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(folder, entry.name)
    if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(fullPath)
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [fullPath] : []
  })
}

// queryKey given as an array whose first element is a string literal, possibly across lines.
const literalInvalidation =
  /(invalidate|remove|refetch|cancel|reset)Queries\(\s*\{[^}]*?queryKey:\s*\[\s*['"`]/g

/**
 * DTK-239: a literal key silently stops matching when the owner module renames its keys. Use the
 * module key factory or queryDomainKeys (shared/config/query-domains) instead.
 */
describe('query invalidation keys', () => {
  it('never uses a literal key to invalidate, remove, refetch, cancel or reset queries', () => {
    const offenders = scannedFolders
      .flatMap((folder) => sourceFiles(path.join(sourceRoot, folder)))
      .flatMap((file) => {
        const source = readFileSync(file, 'utf8')
        return [...source.matchAll(literalInvalidation)].map((match) => {
          const line = source.slice(0, match.index).split('\n').length
          return `${path.relative(sourceRoot, file)}:${line}`
        })
      })

    expect(offenders).toEqual([])
  })
})
