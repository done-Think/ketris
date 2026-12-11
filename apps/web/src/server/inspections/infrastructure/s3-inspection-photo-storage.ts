import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { AppError } from '@server/shared/errors'
import { getS3Client, getUploadsBucketName } from '@server/shared/storage/s3-client'
import { createHash } from 'node:crypto'
import type { InspectionPhotoStorage } from '../application/ports/inspection-photo-storage.port'

const PHOTO_URL_TTL_SECONDS = 15 * 60

function unavailable(error: unknown): never {
  if (error instanceof AppError) throw error
  throw new AppError('Serviço de fotos indisponível.', {
    status: 503,
    code: 'INSPECTION_STORAGE_UNAVAILABLE',
    cause: error,
  })
}

export class S3InspectionPhotoStorage implements InspectionPhotoStorage {
  async store(key: string, body: Uint8Array, contentType: string) {
    try {
      await getS3Client().send(
        new PutObjectCommand({
          Bucket: getUploadsBucketName(),
          Key: key,
          Body: body,
          ContentType: contentType,
          ChecksumSHA256: createHash('sha256').update(body).digest('base64'),
        }),
      )
    } catch (error) {
      unavailable(error)
    }
  }

  async remove(key: string) {
    try {
      await getS3Client().send(
        new DeleteObjectCommand({ Bucket: getUploadsBucketName(), Key: key }),
      )
    } catch (error) {
      unavailable(error)
    }
  }

  async read(key: string) {
    try {
      const object = await getS3Client().send(
        new GetObjectCommand({ Bucket: getUploadsBucketName(), Key: key }),
      )
      return (await object.Body?.transformToByteArray()) ?? null
    } catch (error) {
      if (error instanceof Error && ['NoSuchKey', 'NotFound'].includes(error.name)) return null
      unavailable(error)
    }
  }

  async signedUrl(key: string) {
    try {
      return await getSignedUrl(
        getS3Client(),
        new GetObjectCommand({
          Bucket: getUploadsBucketName(),
          Key: key,
          ResponseCacheControl: 'private, no-store',
        }),
        { expiresIn: PHOTO_URL_TTL_SECONDS },
      )
    } catch (error) {
      unavailable(error)
    }
  }
}
