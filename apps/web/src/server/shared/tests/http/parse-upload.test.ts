// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import {
  uploadedImageMaxBytes,
  uploadedImageMultipartAllowanceBytes,
  uploadedImageTooLargeMessage,
} from '@server/shared/config/uploaded-images'
import {
  InvalidMultipartBodyError,
  readImageUploadForm,
  UploadLengthRequiredError,
  UploadTooLargeError,
} from '@server/shared/http/parse-upload'

import { createMultipartRequest } from '../fixtures/multipart-request'

const maxDeclaredLength = uploadedImageMaxBytes + uploadedImageMultipartAllowanceBytes

function requestDeclaring(contentLength?: string) {
  const request = new Request('http://localhost/upload', {
    method: 'POST',
    headers: contentLength === undefined ? {} : { 'content-length': contentLength },
  })
  const formData = vi.spyOn(request, 'formData')
  return { request, formData }
}

describe('readImageUploadForm', () => {
  it.each([
    ['JSON', 'application/json', '{}'],
    ['multipart malformado', 'multipart/form-data; boundary=x', 'not multipart'],
  ])('responde 400 para corpo %s em vez de erro de servidor', async (_, contentType, body) => {
    const request = new Request('http://localhost/upload', {
      method: 'POST',
      headers: { 'content-type': contentType, 'content-length': String(body.length) },
      body,
    })

    const error = await readImageUploadForm(request).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(InvalidMultipartBodyError)
    expect(error).toMatchObject({ status: 400, code: 'INVALID_MULTIPART_BODY' })
  })

  it('reads the form when the declared size is within the limit', async () => {
    const form = new FormData()
    form.set('file', new File([new Uint8Array(10)], 'photo.jpg', { type: 'image/jpeg' }))

    const read = await readImageUploadForm(
      await createMultipartRequest('http://localhost/upload', form),
    )

    expect(read.get('file')).toMatchObject({ name: 'photo.jpg', size: 10 })
  })

  it('accepts a declared size exactly at the limit', async () => {
    const { request, formData } = requestDeclaring(String(maxDeclaredLength))
    formData.mockResolvedValue(new FormData())

    await expect(readImageUploadForm(request)).resolves.toBeInstanceOf(FormData)
  })

  it('refuses a declared size above the limit before reading the body', async () => {
    const { request, formData } = requestDeclaring(String(maxDeclaredLength + 1))

    await expect(readImageUploadForm(request)).rejects.toThrow(UploadTooLargeError)
    await expect(readImageUploadForm(request)).rejects.toMatchObject({
      status: 413,
      code: 'UPLOAD_TOO_LARGE',
      message: uploadedImageTooLargeMessage,
    })
    expect(formData).not.toHaveBeenCalled()
  })

  it.each([undefined, '', 'abc', '-1', '1e9'])(
    'refuses a missing or invalid declared size %j before reading the body',
    async (contentLength) => {
      const { request, formData } = requestDeclaring(contentLength)

      await expect(readImageUploadForm(request)).rejects.toThrow(UploadLengthRequiredError)
      await expect(readImageUploadForm(request)).rejects.toMatchObject({
        status: 411,
        code: 'UPLOAD_LENGTH_REQUIRED',
      })
      expect(formData).not.toHaveBeenCalled()
    },
  )
})
