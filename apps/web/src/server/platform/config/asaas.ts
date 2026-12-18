import { PaymentGatewayUnavailableError } from '../domain/errors'
import type { AsaasConfig } from '../types/asaas'

export function asaasEnabled() {
  return process.env.ASAAS_ENABLED === 'true'
}

export function getAsaasConfig(): AsaasConfig {
  if (!asaasEnabled()) throw new PaymentGatewayUnavailableError()
  const apiUrl = (process.env.ASAAS_API_URL ?? '').replace(/\/+$/, '')
  const apiKey = process.env.ASAAS_API_KEY ?? ''
  const webhookToken = process.env.ASAAS_WEBHOOK_TOKEN ?? ''
  if (!isHttpsUrl(apiUrl) || !apiKey || !webhookToken) throw new PaymentGatewayUnavailableError()
  return { apiUrl, apiKey, webhookToken }
}

export function asaasPaymentAvailable() {
  try {
    getAsaasConfig()
    return true
  } catch {
    return false
  }
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}
