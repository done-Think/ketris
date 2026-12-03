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
