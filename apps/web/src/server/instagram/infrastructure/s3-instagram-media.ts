import { randomUUID } from 'node:crypto'
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  type GetObjectCommandOutput,
  type ObjectIdentifier,
} from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { propertyMediaKeyFromUrl } from '@server/properties/public/property-media-key'
import { getS3Client, getUploadsBucketName } from '@server/shared/storage/s3-client'
import { getInstagramConfig } from '../config'
import { instagramStorageRequestTimeoutMs } from '../domain/deletion-policy'
import { InstagramError } from '../domain/errors'
import { instagramPreparedMediaKey, instagramRunMediaPrefix } from '../domain/prepared-media-key'
import { mediaSignature } from './token-vault'
import type { InstagramMedia } from '../application/ports/instagram-api.port'
import type { InstagramPhotoCrop } from '@shared/contracts/instagram/photo-crop.types'
import {
  getInstagramCropRectangle,
  getInstagramOutputSize,
  isValidInstagramPhotoCrops,
} from '@shared/contracts/instagram/photo-crop'

const maxDeleteBatch = 1000
const instagramMediaPath = /^(?:instagram\/[^/]+\/[^/]+\/|properties\/[^/]+\/instagram\/[^/]+\/)/

function deletionFailure() {
  return new InstagramError('INSTAGRAM_MEDIA_DELETION_FAILED', undefined, 503)
}

async function readBody(body: NonNullable<GetObjectCommandOutput['Body']>, signal: AbortSignal) {
  const stream = body as { destroy?: (error?: unknown) => void }
  const stop = () => stream.destroy?.(signal.reason)
  if (signal.aborted) stop()
  signal.addEventListener('abort', stop, { once: true })
  try {
    const bytes = await body.transformToByteArray()
    signal.throwIfAborted()
    return bytes
  } finally {
    signal.removeEventListener('abort', stop)
  }
}

export class S3InstagramMedia implements InstagramMedia {
  constructor(private readonly requestTimeoutMs = instagramStorageRequestTimeoutMs) {}

  private signal(deadline = Number.POSITIVE_INFINITY) {
    const remaining = Math.min(this.requestTimeoutMs, deadline - Date.now())
    if (remaining <= 0)
      throw new InstagramError('INSTAGRAM_STORAGE_DEADLINE_EXCEEDED', undefined, 503)
    return AbortSignal.timeout(remaining)
  }

  private async listVersions(prefix: string, matches: (key: string) => boolean, deadline?: number) {
    const objects: ObjectIdentifier[] = []
    const cursors = new Set<string>()
    let keyMarker: string | undefined
    let versionIdMarker: string | undefined
    while (true) {
      const page = await getS3Client().send(
        new ListObjectVersionsCommand({
          Bucket: getUploadsBucketName(),
          Prefix: prefix,
          KeyMarker: keyMarker,
          VersionIdMarker: versionIdMarker,
        }),
        { abortSignal: this.signal(deadline) },
      )
      for (const version of [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])]) {
        if (!version.Key?.startsWith(prefix) || !version.VersionId) throw deletionFailure()
        if (matches(version.Key)) objects.push({ Key: version.Key, VersionId: version.VersionId })
      }
      if (!page.IsTruncated) return objects
      const cursor = JSON.stringify([page.NextKeyMarker, page.NextVersionIdMarker])
      if (!page.NextKeyMarker || !page.NextVersionIdMarker || cursors.has(cursor))
        throw deletionFailure()
      cursors.add(cursor)
      keyMarker = page.NextKeyMarker
      versionIdMarker = page.NextVersionIdMarker
    }
  }

  private async purgeVersions(
    prefix: string,
    matches: (key: string) => boolean,
    deadline?: number,
  ) {
    if (!instagramMediaPath.test(prefix)) throw deletionFailure()
    const objects = await this.listVersions(prefix, matches, deadline)
    for (let index = 0; index < objects.length; index += maxDeleteBatch) {
      const response = await getS3Client().send(
        new DeleteObjectsCommand({
          Bucket: getUploadsBucketName(),
          Delete: { Objects: objects.slice(index, index + maxDeleteBatch), Quiet: true },
        }),
        { abortSignal: this.signal(deadline) },
      )
      if (response.Errors?.length) throw deletionFailure()
    }
    if ((await this.listVersions(prefix, matches, deadline)).length) throw deletionFailure()
  }

  async remove(keys: string[], deadline?: number) {
    for (const key of new Set(keys))
      await this.purgeVersions(key, (stored) => stored === key, deadline)
  }

  async removePrefix(prefix: string, deadline?: number) {
    await this.purgeVersions(prefix, () => true, deadline)
  }

  private async render(
    key: string,
    crop: InstagramPhotoCrop | undefined,
    size: { width: number; height: number },
  ) {
    const signal = this.signal()
    const object = await getS3Client().send(
      new GetObjectCommand({ Bucket: getUploadsBucketName(), Key: key }),
      { abortSignal: signal },
    )
    if (!object.Body || !object.ContentLength || object.ContentLength > 12 * 1024 * 1024)
      throw new InstagramError('INSTAGRAM_INVALID_IMAGE')
    const body = await readBody(object.Body, signal)
    const oriented = await sharp(body, { limitInputPixels: 40_000_000 })
      .rotate()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true })
    const output = await sharp(oriented.data, { raw: oriented.info })
      .extract(getInstagramCropRectangle(oriented.info.width, oriented.info.height, crop))
      .resize(size.width, size.height, { fit: 'fill' })
      .jpeg({ quality: 85 })
      .toBuffer()
    if (output.length > 8 * 1024 * 1024) throw new InstagramError('INSTAGRAM_IMAGE_TOO_LARGE')
    return output
  }

  async prepare(
    tenantId: string,
    jobId: string,
    urls: string[],
    crops: InstagramPhotoCrop[] = [],
    holdsLease: () => Promise<boolean> = async () => true,
  ) {
    if (!isValidInstagramPhotoCrops(urls, crops))
      throw new InstagramError('INSTAGRAM_INVALID_MEDIA')
    const outputSize = getInstagramOutputSize(
      crops.find((crop) => crop.url === urls[0])?.aspectRatio,
    )
    const config = getInstagramConfig()
    const runId = randomUUID()
    const runPrefix = instagramRunMediaPrefix(tenantId, jobId, runId)
    const assertLease = async () => {
      if (!(await holdsLease())) throw new InstagramError('INSTAGRAM_LEASE_LOST', undefined, 409)
    }
    const keys: string[] = []
    let written = false
    try {
      for (const [index, source] of urls.entries()) {
        const key = propertyMediaKeyFromUrl(source, tenantId, config.mediaOrigin)
        if (!key) {
          throw new InstagramError(
            'INSTAGRAM_UNSUPPORTED_MEDIA',
            'Envie novamente a foto pelo cadastro do imóvel.',
          )
        }
        const output = await this.render(
          key,
          crops.find((crop) => crop.url === source),
          outputSize,
        )
        const preparedKey = instagramPreparedMediaKey(tenantId, jobId, runId, index)
        await assertLease()
        written = true
        await getS3Client().send(
          new PutObjectCommand({
            Bucket: getUploadsBucketName(),
            Key: preparedKey,
            Body: output,
            ContentType: 'image/jpeg',
          }),
          { abortSignal: this.signal() },
        )
        keys.push(preparedKey)
        await assertLease()
      }
      return keys
    } catch (error) {
      if (written) await this.removePrefix(runPrefix).catch(() => undefined)
      throw error
    }
  }

  url(jobId: string, index: number) {
    const expires = Math.floor(Date.now() / 1000) + 48 * 3600
    const path = `${jobId}/${index}/${expires}`
    return `${getInstagramConfig().mediaOrigin}/api/instagram/media/${jobId}/${index}?expires=${expires}&signature=${mediaSignature(path)}`
  }
}
