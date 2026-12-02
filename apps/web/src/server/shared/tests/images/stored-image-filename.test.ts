import { describe, expect, it } from 'vitest'

import { withStoredImageExtension } from '@server/shared/images/stored-image-filename'

describe('withStoredImageExtension', () => {
  it.each([
    ['casa.jpg', 'image/jpeg', 'casa.jpg'],
    ['casa.JPEG', 'image/jpeg', 'casa.JPEG'],
    ['logo.webp', 'image/webp', 'logo.webp'],
    ['logo.png', 'image/webp', 'logo.webp'],
    ['foto.png', 'image/jpeg', 'foto.jpg'],
    ['minha.foto.png', 'image/webp', 'minha.foto.webp'],
    ['sem-extensao', 'image/jpeg', 'sem-extensao.jpg'],
    ['.png', 'image/webp', '.png.webp'],
  ] as const)('stores %s as %s with the name %s', (filename, contentType, expected) => {
    expect(withStoredImageExtension(filename, contentType)).toBe(expected)
  })
})
