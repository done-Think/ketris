import type {
  DirectoryEntryKey,
  DirectoryPage,
  DirectoryQuery,
  PublicReviewSummary,
  Rated,
} from './directory'

export interface RatedSubjectRef {
  id: string
  tenantId: string
}

export interface RatedDirectorySource<TItem> {
  listPublished(query: DirectoryQuery): Promise<DirectoryPage<TItem>>
  listPublishedKeys(q: string | undefined): Promise<DirectoryEntryKey[]>
  findPublishedByIds(ids: string[]): Promise<TItem[]>
}

export type RatedDirectoryPage<TItem> = DirectoryPage<Rated<TItem>>

export type ReviewedProfile<TItem> = Rated<TItem> & { reviewSummary: PublicReviewSummary | null }
