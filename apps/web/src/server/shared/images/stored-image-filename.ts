import { storedImageExtensions } from '../config/uploaded-images'
import type { StoredImageContentType } from '../types/uploaded-image'

export function withStoredImageExtension(
  filename: string,
  contentType: StoredImageContentType,
): string {
  const extensions = storedImageExtensions[contentType]
  const dot = filename.lastIndexOf('.')
  if (dot > 0 && extensions.includes(filename.slice(dot + 1).toLowerCase())) return filename
  return `${dot > 0 ? filename.slice(0, dot) : filename}.${extensions[0]}`
}
