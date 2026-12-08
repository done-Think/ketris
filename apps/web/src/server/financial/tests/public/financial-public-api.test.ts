import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const sourceRoot = path.resolve(__dirname, '../../../..')

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(folder, entry.name)
    if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(fullPath)
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [fullPath] : []
  })
}

/** DTK-222: other modules create charges only through server/financial/public. */
describe('financial module boundary', () => {
  it('has no production import of financial infrastructure outside the financial module', () => {
    const financialRoot = path.join(sourceRoot, 'server', 'financial')
    const offenders = sourceFiles(sourceRoot)
      .filter((file) => !file.startsWith(financialRoot + path.sep))
      .filter((file) =>
        /from ['"]@server\/financial\/infrastructure\//.test(readFileSync(file, 'utf8')),
      )
      .map((file) => path.relative(sourceRoot, file))

    expect(offenders).toEqual([])
  })
})
