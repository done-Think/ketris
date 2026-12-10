import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3'
import type { Mock } from 'vitest'

export type StoredVersion = { Key: string; VersionId: string; marker?: boolean; Body?: Buffer }

export function versionedBucket(send: Mock, initial: StoredVersion[], pageSize = 1000) {
  const objects = [...initial]
  let nextVersion = 0
  const position = (item: StoredVersion) => `${item.Key}\u0000${item.VersionId}`
  send.mockImplementation(async (command) => {
    if (command instanceof ListObjectVersionsCommand) {
      const { Prefix = '', KeyMarker, VersionIdMarker } = command.input
      const after = KeyMarker ? `${KeyMarker}\u0000${VersionIdMarker}` : ''
      const matching = objects
        .filter((item) => item.Key.startsWith(Prefix) && position(item) > after)
        .sort((a, b) => position(a).localeCompare(position(b)))
      const page = matching.slice(0, pageSize)
      const last = page.at(-1)
      const truncated = matching.length > pageSize
      return {
        IsTruncated: truncated,
        NextKeyMarker: truncated ? last?.Key : undefined,
        NextVersionIdMarker: truncated ? last?.VersionId : undefined,
        Versions: page
          .filter((item) => !item.marker)
          .map(({ Key, VersionId }) => ({ Key, VersionId })),
        DeleteMarkers: page
          .filter((item) => item.marker)
          .map(({ Key, VersionId }) => ({ Key, VersionId })),
      }
    }
    if (command instanceof DeleteObjectsCommand) {
      for (const { Key, VersionId } of command.input.Delete?.Objects ?? []) {
        if (!Key) continue
        if (!VersionId) objects.push({ Key, VersionId: `marker-${nextVersion++}`, marker: true })
        const index = objects.findIndex((item) => item.Key === Key && item.VersionId === VersionId)
        if (index >= 0) objects.splice(index, 1)
      }
      return {}
    }
    if (command instanceof PutObjectCommand) {
      objects.push({ Key: command.input.Key ?? '', VersionId: `v-${nextVersion++}` })
      return {}
    }
    if (command instanceof GetObjectCommand) {
      const body = objects.find((item) => item.Key === command.input.Key && item.Body)?.Body
      if (!body) throw new Error('NoSuchKey')
      return { ContentLength: body.length, Body: { transformToByteArray: async () => body } }
    }
    throw new Error('Unexpected storage command')
  })
  return objects
}
