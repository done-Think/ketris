export interface AsaasConfig {
  apiUrl: string
  apiKey: string
  webhookToken: string
}

export interface AsaasRequestOptions {
  method?: 'GET' | 'POST' | 'PUT'
  body?: Record<string, unknown>
}
