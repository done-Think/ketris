import { NextRequest } from 'next/server'

export async function createMultipartRequest(
  url: string,
  form: FormData,
  headers: Record<string, string> = {},
) {
  const encoded = new Request(url, { method: 'POST', body: form })
  const body = new Uint8Array(await encoded.arrayBuffer())
  return new NextRequest(url, {
    method: 'POST',
    body,
    headers: {
      ...headers,
      'content-type': encoded.headers.get('content-type') ?? '',
      'content-length': String(body.byteLength),
    },
  })
}
