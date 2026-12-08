import assert from 'node:assert/strict'
import { test } from 'node:test'

import { TYPECHECK_HEAP_MB, typecheckCommands, typecheckEnv } from '../typecheck.mjs'

test('typecheck sets a heap limit large enough for the project by default', () => {
  const env = typecheckEnv({})
  assert.equal(env.NODE_OPTIONS, `--max-old-space-size=${TYPECHECK_HEAP_MB}`)
  assert.ok(TYPECHECK_HEAP_MB >= 4096)
})

test('typecheck keeps other NODE_OPTIONS and appends the heap limit', () => {
  assert.equal(
    typecheckEnv({ NODE_OPTIONS: '--enable-source-maps' }, 4096).NODE_OPTIONS,
    '--enable-source-maps --max-old-space-size=4096',
  )
})

test('typecheck respects a heap limit chosen by the caller', () => {
  const env = typecheckEnv({ NODE_OPTIONS: '--max-old-space-size=8192' })
  assert.equal(env.NODE_OPTIONS, '--max-old-space-size=8192')
})

test('typecheck generates the route types before running tsc', () => {
  assert.deepEqual(
    typecheckCommands().map(([bin]) => bin),
    ['next', 'tsc'],
  )
})
