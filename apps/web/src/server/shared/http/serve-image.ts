import { GetObjectCommand } from '@aws-sdk/client-s3'
import { NextResponse } from 'next/server'

import { getS3Client, getUploadsBucketName } from '../storage/s3-client'
import { storedMediaLengthHeader, storedMediaSecurityHeaders } from './stored-media-headers'

export async function serveStoredImage(key: string): Promise<NextResponse> {
  try {
    const object = await getS3Client().send(
      new GetObjectCommand({ Bucket: getUploadsBucketName(), Key: key }),
    )
    const body = object.Body?.transformToWebStream()
    if (!body) return new NextResponse(null, { status: 404 })
    return new NextResponse(body, {
      headers: {
        'Content-Type': object.ContentType ?? 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
        ...storedMediaLengthHeader(object.ContentLength),
        ...storedMediaSecurityHeaders,
      },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchKey')
      return new NextResponse(null, { status: 404 })
    throw error
  }
}
