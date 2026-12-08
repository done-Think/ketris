import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const sourceRoot = path.resolve(__dirname, '../../..')
const scannedFolders = ['app', 'modules', 'server', 'shared']
const digitsHelper = path.join('shared', 'lib', 'utils', 'digits.ts')

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(folder, entry.name)
    if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(fullPath)
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [fullPath] : []
  })
}

const files = scannedFolders.flatMap((folder) => sourceFiles(path.join(sourceRoot, folder)))
const relative = (file: string) => path.relative(sourceRoot, file)

describe('shared helpers', () => {
  it('strips non-digits only through digitsOnly', () => {
    const offenders = files
      .filter((file) => relative(file) !== digitsHelper)
      .filter((file) => readFileSync(file, 'utf8').includes(String.raw`/\D/g`))
      .map(relative)

    expect(offenders).toEqual([])
  })

  it('keeps a single CPF validator', () => {
    const validators = files
      .filter((file) => /export function isValidCpf\b/.test(readFileSync(file, 'utf8')))
      .map(relative)

    expect(validators).toEqual([path.join('shared', 'schemas', 'cpf-schema.ts')])
  })

  it('keeps no style file identical to another', () => {
    const byContent = new Map<string, string[]>()
    for (const file of files.filter((file) => file.includes(`${path.sep}styles${path.sep}`))) {
      const content = readFileSync(file, 'utf8')
      byContent.set(content, [...(byContent.get(content) ?? []), relative(file)])
    }

    expect([...byContent.values()].filter((group) => group.length > 1)).toEqual([])
  })

  it('keeps no style block repeated in the style files', () => {
    const byBlock = new Map<string, string[]>()
    for (const file of files.filter((file) => file.includes(`${path.sep}styles${path.sep}`))) {
      const source = ts.createSourceFile(
        file,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      )
      const visit = (node: ts.Node): void => {
        if (ts.isObjectLiteralExpression(node) && node.properties.length >= 3) {
          const block = node.getText(source).replace(/[\s,]+/g, ' ')
          byBlock.set(block, [...(byBlock.get(block) ?? []), relative(file)])
          return
        }
        ts.forEachChild(node, visit)
      }
      visit(source)
    }

    expect([...byBlock.values()].filter((group) => group.length > 1)).toEqual([])
  })
})
