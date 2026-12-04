import { PropertyMediaStorageUnavailableError } from '../domain/errors'

export function propertyMediaStorageError(cause: unknown) {
  return new PropertyMediaStorageUnavailableError(cause)
}
