import type { InstagramPublicationList, InstagramPublicationStatus } from '../types/instagram'

const activeStatuses: readonly InstagramPublicationStatus[] = [
  'QUEUED',
  'PREPARING',
  'READY',
  'PUBLISHING',
  'VERIFYING',
]
export const instagramActivePollingMs = 5000
export const instagramPublishedPollingMs = 60_000

export function instagramPublicationsPollingInterval(
  data: InstagramPublicationList | undefined,
  error: unknown,
): number | false {
  if (error) return false
  if (data?.publications.some((publication) => activeStatuses.includes(publication.status)))
    return instagramActivePollingMs
  if (data?.publications.some((publication) => publication.status === 'PUBLISHED'))
    return instagramPublishedPollingMs
  return false
}
