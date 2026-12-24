export interface AsaasConfig {
  apiUrl: string
  apiKey: string
  webhookToken: string
}

export interface AsaasRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: Record<string, unknown>
}
