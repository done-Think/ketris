import { afterEach, describe, expect, it, vi } from 'vitest'

import { asaasPaymentAvailable, getAsaasConfig } from '../../config/asaas'
import { PaymentGatewayUnavailableError } from '../../domain/errors'

function configure(env: Record<string, string>) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
}

const sandbox = {
  ASAAS_ENABLED: 'true',
  ASAAS_API_URL: 'https://api-sandbox.asaas.com/',
  ASAAS_API_KEY: 'test-key',
  ASAAS_WEBHOOK_TOKEN: 'test-token',
}

describe('Asaas config', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('reads the sandbox config without the trailing slash', () => {
    configure(sandbox)

    expect(getAsaasConfig()).toEqual({
      apiUrl: 'https://api-sandbox.asaas.com',
      apiKey: 'test-key',
      webhookToken: 'test-token',
    })
    expect(asaasPaymentAvailable()).toBe(true)
  })

  it.each([
    ['disabled', { ...sandbox, ASAAS_ENABLED: 'false' }],
    ['without key', { ...sandbox, ASAAS_API_KEY: '' }],
    ['with an http URL', { ...sandbox, ASAAS_API_URL: 'http://api-sandbox.asaas.com' }],
  ])('reports the payment as unavailable when %s', (_label, env) => {
    configure(env)

    expect(() => getAsaasConfig()).toThrow(PaymentGatewayUnavailableError)
    expect(asaasPaymentAvailable()).toBe(false)
  })
})
