import { describe, expect, it } from 'vitest'
import {
  instagramActivePollingMs,
  instagramPublicationsPollingInterval,
  instagramPublishedPollingMs,
} from '../../utils/instagram-polling'
import type { InstagramPublicationStatus } from '../../types/instagram'

const listWith = (status: InstagramPublicationStatus) => ({
  publications: [
    {
      id: 'job-1',
      propertyId: 'property-1',
      accountId: 'account-1',
      status,
      permalink: null,
      errorCode: null,
      createdAt: '2026-12-11T12:00:00.000Z',
    },
  ],
})

describe('Instagram publication polling', () => {
  it.each(['QUEUED', 'PREPARING', 'READY', 'PUBLISHING', 'VERIFYING'] as const)(
    'polls every 5 s while a job is %s',
    (status) => {
      expect(instagramPublicationsPollingInterval(listWith(status), null)).toBe(
        instagramActivePollingMs,
      )
    },
  )

  it('checks a published post every minute', () => {
    expect(instagramPublicationsPollingInterval(listWith('PUBLISHED'), null)).toBe(
      instagramPublishedPollingMs,
    )
  })

  it.each(['FAILED', 'BLOCKED', 'CANCELLED'] as const)('does not poll a %s job', (status) => {
    expect(instagramPublicationsPollingInterval(listWith(status), null)).toBe(false)
  })

  it('stops polling while the last request failed, even with an active job', () => {
    expect(
      instagramPublicationsPollingInterval(listWith('PUBLISHING'), new Error('unavailable')),
    ).toBe(false)
  })
})
