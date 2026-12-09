// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpFaceEngine } from '../face-match/http-face-engine'

type Endpoint = { request: Record<string, unknown>; response: Record<string, unknown> }
const contract = JSON.parse(
  readFileSync(
    new URL(
      '../../../../../../services/face_check_engine/contract/engine-contract.v1.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as { version: number; endpoints: Record<string, Endpoint> }

const image = new Uint8Array([1, 2, 3])
const engine = new HttpFaceEngine('http://engine.test', 1000, 'synthetic-token')
const calls: Record<string, () => Promise<unknown>> = {
  '/framing': () => engine.framing(image),
  '/proximity': () => engine.proximity(image, image),
  '/document-regions': () => engine.documentRegions(image),
  '/match': () => engine.match(image, image),
  '/inspect': () => engine.inspect('front', image, { name: 'Maria Silva', cpf: '52998224725' }),
  '/liveness': () => engine.verifyLiveness(image, [{ challenge: 'turnLeft', image }]),
}

afterEach(() => vi.unstubAllGlobals())

describe('Node ↔ Python face check engine contract (v1)', () => {
  it('covers every engine endpoint the Node client calls', () => {
    expect(contract.version).toBe(1)
    expect(Object.keys(contract.endpoints).sort()).toEqual(Object.keys(calls).sort())
  })

  it.each(Object.keys(calls))(
    '%s sends the contract request and reads its response',
    async (path) => {
      const endpoint = contract.endpoints[path]
      const fetch = vi.fn(async () => Response.json(endpoint.response))
      vi.stubGlobal('fetch', fetch)

      await expect(calls[path]()).resolves.toBeDefined()

      const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
      expect(url).toBe(`http://engine.test${path}`)
      expect(JSON.parse(String(init.body))).toEqual(endpoint.request)
    },
  )
})
