// @vitest-environment node
import { S3Client } from '@aws-sdk/client-s3'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ChargeReceiptNotFoundError,
  ChargeReceiptStorageUnavailableError,
} from '../../domain/errors'
import { S3ChargeReceiptStorage } from '../../infrastructure/s3-charge-receipt-storage'

const client = new S3Client({
  region: 'us-east-1',
  endpoint: 'http://127.0.0.1:3102',
  forcePathStyle: true,
  credentials: { accessKeyId: 'local-tests-only', secretAccessKey: 'local-tests-only' },
})
afterEach(() => vi.restoreAllMocks())

describe('S3ChargeReceiptStorage failures', () => {
  it('keeps the S3 error as the cause of the public 503 without exposing it', async () => {
    const cause = Object.assign(new Error('AccessDenied on private-receipts/tenant-1'), {
      name: 'AccessDenied',
    })
    vi.spyOn(client, 'send').mockRejectedValue(cause as never)
    const storage = new S3ChargeReceiptStorage(client, 'private-test')

    const error = await storage.inspect('key').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ChargeReceiptStorageUnavailableError)
    expect(error).toMatchObject({ status: 503, code: 'CHARGE_RECEIPT_STORAGE_UNAVAILABLE', cause })
    expect((error as Error).message).not.toContain('private-receipts')
  })

  it('still maps a missing object to not found', async () => {
    vi.spyOn(client, 'send').mockRejectedValue(
      Object.assign(new Error('missing'), { name: 'NoSuchKey' }) as never,
    )
    const storage = new S3ChargeReceiptStorage(client, 'private-test')

    await expect(storage.inspect('key')).rejects.toBeInstanceOf(ChargeReceiptNotFoundError)
  })
})
