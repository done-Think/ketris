import { vi } from 'vitest'

import type { ImageSanitizer } from '@server/shared/images/image-sanitizer.port'
import type { SanitizedImage } from '@server/shared/types/uploaded-image'

export const sanitizedJpeg: SanitizedImage = {
  filename: 'photo.jpg',
  contentType: 'image/jpeg',
  body: Buffer.from([0xff, 0xd8, 0xff, 0xdb]),
}

export function createImageSanitizer(result: SanitizedImage | null = sanitizedJpeg) {
  return { sanitize: vi.fn<ImageSanitizer['sanitize']>().mockResolvedValue(result) }
}
