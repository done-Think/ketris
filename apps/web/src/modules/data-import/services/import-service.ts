import { BaseService } from '@shared/lib/api/base-service'
import type { ImportKind, ImportPreviewRow } from '../types/data-import'

class ImportService extends BaseService {
  preview<Kind extends ImportKind>(kind: Kind, file: File): Promise<ImportPreviewRow<Kind>[]> {
    const formData = new FormData()
    formData.append('file', file)
    return this.http
      .post<{ rows: ImportPreviewRow<Kind>[] }>(`/imports/${kind}/preview`, formData, {
        headers: { 'Content-Type': undefined },
      })
      .then((data) => data.rows)
  }
}

export const importService = new ImportService()
