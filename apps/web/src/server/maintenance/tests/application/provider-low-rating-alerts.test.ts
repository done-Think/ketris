import { describe, expect, it, vi } from 'vitest'

import type { MaintenanceEvents } from '../../application/ports/maintenance-events.port'
import type { MaintenanceProviderReviews } from '../../application/ports/maintenance-provider-reviews.port'
import { ProviderLowRatingAlerts } from '../../application/provider-low-rating-alerts'

const change = {
  tenantId: 'tenant-1',
  providerId: 'provider-1',
  reviewId: 'r3',
  previousAverage: null,
}

function setup(averages: number[] | Error) {
  const reviews: MaintenanceProviderReviews = {
    summaries: vi.fn(),
    comments: vi.fn(),
    averages:
      averages instanceof Error
        ? vi.fn().mockRejectedValue(averages)
        : vi
            .fn()
            .mockResolvedValue(
              averages.map((average, index) => ({ reviewId: `r${index + 1}`, average })),
            ),
  }
  const events: MaintenanceEvents = {
    opened: vi.fn(),
    updated: vi.fn(),
    completed: vi.fn(),
    providerRatedLow: vi.fn(),
  }
  const failures = { report: vi.fn() }
  return {
    alerts: new ProviderLowRatingAlerts(reviews, events, failures),
    reviews,
    events,
    failures,
  }
}

describe('ProviderLowRatingAlerts', () => {
  it('avisa a gestão com quantas notas baixas seguidas o prestador tem', async () => {
    const { alerts, reviews, events } = setup([4, 2, 1])

    await alerts.reviewChanged(change)

    expect(reviews.averages).toHaveBeenCalledWith('tenant-1', 'provider-1')
    expect(events.providerRatedLow).toHaveBeenCalledWith('provider-1', 2)
  })

  it('não avisa quando a mudança não começou uma sequência', async () => {
    const { alerts, events } = setup([2, 1, 1])

    await alerts.reviewChanged(change)

    expect(events.providerRatedLow).not.toHaveBeenCalled()
  })

  it('registra a falha sem derrubar a avaliação já gravada', async () => {
    const { alerts, events, failures } = setup(new Error('db down'))

    await expect(alerts.reviewChanged(change)).resolves.toBeUndefined()
    expect(events.providerRatedLow).not.toHaveBeenCalled()
    expect(failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'maintenance', operation: 'provider_low_rating_alert' }),
    )
  })
})
