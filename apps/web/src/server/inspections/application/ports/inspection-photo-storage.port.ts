export interface InspectionPhotoStorage {
  store(key: string, body: Uint8Array, contentType: string): Promise<void>
  remove(key: string): Promise<void>
  read(key: string): Promise<Uint8Array | null>
  signedUrl(key: string): Promise<string | null>
}
