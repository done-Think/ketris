export const jpegSignature = [0xff, 0xd8, 0xff]
export const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const riffSignature = [0x52, 0x49, 0x46, 0x46]
const webpSignature = [0x57, 0x45, 0x42, 0x50]

export function startsWithBytes(body: Uint8Array, bytes: number[], offset = 0): boolean {
  return (
    body.length >= offset + bytes.length &&
    bytes.every((byte, index) => body[offset + index] === byte)
  )
}

export function hasUploadedImageSignature(body: Uint8Array): boolean {
  return (
    startsWithBytes(body, jpegSignature) ||
    startsWithBytes(body, pngSignature) ||
    (startsWithBytes(body, riffSignature) && startsWithBytes(body, webpSignature, 8))
  )
}
