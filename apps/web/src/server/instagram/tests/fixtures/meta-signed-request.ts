import { createHmac } from 'node:crypto'

type MetaSignedRequestPayload = {
  userId: string | number
  issuedAt?: number
  algorithm?: string
  secret?: string
}

export function metaSignedRequest({
  userId,
  issuedAt = Math.floor(Date.now() / 1000),
  algorithm = 'HMAC-SHA256',
  secret = 'test-app-secret',
}: MetaSignedRequestPayload) {
  const payload = Buffer.from(
    JSON.stringify({ algorithm, user_id: userId, issued_at: issuedAt }),
  ).toString('base64url')
  const signature = createHmac('sha256', secret).update(payload).digest('base64url')
  return `${signature}.${payload}`
}

export function metaCallbackBody(signedRequest: string) {
  return new URLSearchParams({ signed_request: signedRequest })
}
