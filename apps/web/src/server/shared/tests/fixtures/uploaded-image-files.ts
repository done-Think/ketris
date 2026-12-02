import sharp, { type FormatEnum } from 'sharp'

export async function createTestImage(format: keyof FormatEnum | 'avif', width = 64, height = 48) {
  const image = sharp({
    create: { width, height, channels: 3, background: { r: 40, g: 110, b: 220 } },
  })
  return image.toFormat(format).toBuffer()
}

export const gpsIfdPointerTags = [Buffer.from([0x88, 0x25]), Buffer.from([0x25, 0x88])]

export function createPhotoWithGps() {
  return sharp({ create: { width: 64, height: 48, channels: 3, background: '#286edc' } })
    .withExif({
      IFD0: { Make: 'Test Camera' },
      IFD3: {
        GPSLatitudeRef: 'S',
        GPSLatitude: '23/1 33/1 0/1',
        GPSLongitudeRef: 'W',
        GPSLongitude: '46/1 38/1 0/1',
      },
    })
    .jpeg()
    .toBuffer()
}

export function createSidewaysPhoto() {
  return sharp({ create: { width: 80, height: 40, channels: 3, background: '#286edc' } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer()
}

export function createTransparentPng() {
  return sharp({
    create: { width: 16, height: 16, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer()
}

const gifFrame = (pixel: number) => [
  0x21,
  0xf9,
  0x04,
  0x00,
  0x0a,
  0x00,
  0x00,
  0x00,
  0x2c,
  0,
  0,
  0,
  0,
  1,
  0,
  1,
  0,
  0,
  0x02,
  0x02,
  pixel,
  0x01,
  0x00,
]

const twoFrameGif = Buffer.from([
  ...Buffer.from('GIF89a'),
  ...[1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255],
  ...[0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0],
  ...gifFrame(0x44),
  ...gifFrame(0x4c),
  0x3b,
])

export function createAnimatedWebp() {
  return sharp(twoFrameGif, { animated: true }).webp().toBuffer()
}

export const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWPQyLsDAAI0AXOU5AAcAAAAAElFTkSuQmCC',
  'base64',
)

export const disguisedFiles = {
  html: Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>'),
  pdf: Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n'),
  zip: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00]),
  svg: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>',
  ),
  jpegHeaderWithHtml: Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    Buffer.from('<html><script>alert(1)</script></html>'),
  ]),
  pngHeaderWithHtml: Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('<html><script>alert(1)</script></html>'),
  ]),
}
