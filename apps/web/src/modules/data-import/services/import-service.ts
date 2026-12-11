import { BaseService } from '@shared/lib/api/base-service'
import type {
  ImportCommitResult,
  ImportCommitRow,
  ImportKind,
  ImportPreviewRow,
} from '../types/data-import'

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

  commit<Kind extends ImportKind>(
    kind: Kind,
    rows: ImportCommitRow<Kind>[],
  ): Promise<ImportCommitResult[]> {
    return this.http
      .post<{ results: ImportCommitResult[] }>(`/imports/${kind}`, { rows })
      .then((data) => data.results)
  }
}

export const importService = new ImportService()
