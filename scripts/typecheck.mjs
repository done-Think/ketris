import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

// The project type-checks ~8,000 files and about 2.9 GB of heap (DTK-265). Node's default heap
// limit depends on the machine's memory and can be too small on 8 GB hosts or CI runners, so the
// limit is set here for every platform. A limit chosen by the caller is kept.
export const TYPECHECK_HEAP_MB = 6144

export function typecheckEnv(env = process.env, heapMb = TYPECHECK_HEAP_MB) {
  const current = env.NODE_OPTIONS ?? ''
  if (/--max-old-space-size/.test(current)) return { ...env }
  return { ...env, NODE_OPTIONS: `${current} --max-old-space-size=${heapMb}`.trim() }
}

export function typecheckCommands() {
  return [
    ['next', ['typegen']],
    ['tsc', ['--noEmit']],
  ]
}

export function runTypecheck(cwd = process.cwd(), env = process.env) {
  const typecheckedEnv = typecheckEnv(env)
  for (const [bin, args] of typecheckCommands()) {
    const result = spawnSync('npx', ['--no-install', bin, ...args], {
      cwd,
      env: typecheckedEnv,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
    if (result.status !== 0) return result.status ?? 1
  }
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exit(runTypecheck())
