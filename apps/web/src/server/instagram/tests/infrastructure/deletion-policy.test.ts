import { describe, expect, it } from 'vitest'
import * as cron from '@/app/api/cron/instagram/route'
import * as deauthorize from '@/app/api/instagram/deauthorize/route'
import * as dataDeletion from '@/app/api/instagram/data-deletion/route'
import * as publications from '@/app/api/instagram/properties/[propertyId]/publications/route'
import * as retry from '@/app/api/instagram/publications/[id]/retry/route'
import {
  instagramDeletionLeaseMinutes,
  instagramDeletionSweepBudgetMs,
  instagramDeletionSweepDelayMinutes,
  instagramImmediateDeletionBudgetMs,
  instagramStorageRequestTimeoutMs,
} from '../../domain/deletion-policy'

const workerRoutes = { cron, publications, retry }
const deletionRoutes = { cron, deauthorize, dataDeletion }

describe('Instagram deletion timing policy', () => {
  it.each(Object.entries({ ...workerRoutes, ...deletionRoutes }))(
    'gives the %s route an explicit platform limit',
    (_name, route) => {
      expect(route.maxDuration).toBeGreaterThan(0)
      expect(route.maxDuration).toBeLessThanOrEqual(120)
    },
  )

  it('waits longer than any worker can live, plus one storage request, before the final sweep', () => {
    const longestWorkerMs = Math.max(
      ...Object.values(workerRoutes).map(({ maxDuration }) => maxDuration * 1000),
    )
    expect(instagramDeletionSweepDelayMinutes * 60_000).toBeGreaterThan(
      longestWorkerMs + instagramStorageRequestTimeoutMs,
    )
  })

  it('keeps a claimed deletion leased longer than the cron function can live', () => {
    expect(instagramDeletionLeaseMinutes * 60_000).toBeGreaterThan(cron.maxDuration * 1000)
  })

  it('ends the immediate cleanup and the cron sweep inside their functions', () => {
    expect(instagramImmediateDeletionBudgetMs + instagramStorageRequestTimeoutMs).toBeLessThan(
      dataDeletion.maxDuration * 1000,
    )
    expect(instagramDeletionSweepBudgetMs + instagramStorageRequestTimeoutMs).toBeLessThan(
      cron.maxDuration * 1000,
    )
  })
})
