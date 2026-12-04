export function streamingOnlyS3Body(bytes: number[]) {
  return {
    transformToWebStream: () =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(bytes))
          controller.close()
        },
      }),
    transformToByteArray: async (): Promise<Uint8Array> => {
      throw new Error('Stored objects must be streamed, not buffered.')
    },
  }
}

export function s3BodyFailingMidStream(firstBytes: number[]) {
  return {
    ...streamingOnlyS3Body(firstBytes),
    transformToWebStream: () =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(firstBytes))
        },
        pull(controller) {
          controller.error(new Error('S3 connection reset'))
        },
      }),
  }
}
