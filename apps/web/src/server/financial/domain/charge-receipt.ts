import { jpegSignature, pngSignature } from '@server/shared/images/image-signatures'
import type { ChargeReceiptDescriptor } from '../types/charge-receipt'

const extensions: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

const signatures: Record<string, number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d],
  'image/jpeg': jpegSignature,
  'image/png': pngSignature,
}

export function chargeReceiptObjectKey(
  descriptor: Pick<ChargeReceiptDescriptor, 'tenantId' | 'chargeId' | 'id' | 'contentType'>,
): string {
  return `financial/${descriptor.tenantId}/${descriptor.chargeId}/${descriptor.id}.${extensions[descriptor.contentType] ?? 'bin'}`
}

export function matchesReceiptSignature(contentType: string, bytes: Uint8Array): boolean {
  const signature = signatures[contentType]
  return Boolean(signature) && signature.every((byte, index) => bytes[index] === byte)
}
