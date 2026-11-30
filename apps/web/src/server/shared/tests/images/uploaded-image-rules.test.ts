import { describe, expect, it } from 'vitest'

import {
  hasUploadedImageSignature,
  jpegSignature,
  pngSignature,
  startsWithBytes,
} from '@server/shared/images/image-signatures'

const webpHeader = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]

describe('uploaded image rules', () => {
  it.each([
    ['JPEG', jpegSignature],
    ['PNG', pngSignature],
    ['WebP', webpHeader],
  ])('recognizes the %s signature', (_name, bytes) => {
    expect(hasUploadedImageSignature(new Uint8Array([...bytes, 1, 2, 3]))).toBe(true)
  })

  it.each([
    ['empty file', []],
    ['HTML', [...Buffer.from('<html>')]],
    ['PDF', [...Buffer.from('%PDF-1.4')]],
    ['truncated JPEG signature', jpegSignature.slice(0, 2)],
    ['RIFF that is not WebP', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]],
  ])('rejects %s', (_name, bytes) => {
    expect(hasUploadedImageSignature(new Uint8Array(bytes))).toBe(false)
  })

  it('compares bytes at an offset without reading past the end', () => {
    expect(startsWithBytes(new Uint8Array([0, 1, 2]), [1, 2], 1)).toBe(true)
    expect(startsWithBytes(new Uint8Array([0, 1]), [1, 2], 1)).toBe(false)
  })
})
