import { isAgencyManager } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'
import {
  canReadProviderRatings,
  clampProviderPage,
  providerRating,
  providerRatings,
  rankProvidersByRating,
} from '../../domain/maintenance-provider-ranking'
import { reviewActorOf } from '../../domain/maintenance-review-policy'
import type { ListMaintenanceProvidersInput } from '../../types/maintenance-provider'
import type { MaintenanceProviderListPage } from '../../types/maintenance-review'
import { maintenanceProviderTenant } from '../maintenance-provider-scope'
import type { MaintenanceProviderRepository } from '../ports/maintenance-provider-repository.port'
import type { MaintenanceProviderReviews } from '../ports/maintenance-provider-reviews.port'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'

export class ListMaintenanceProvidersUseCase {
  constructor(
    private readonly repository: MaintenanceProviderRepository,
    private readonly tickets: MaintenanceTicketRepository,
    private readonly reviews?: MaintenanceProviderReviews,
  ) {}
  async execute(input: ListMaintenanceProvidersInput): Promise<MaintenanceProviderListPage> {
    if (input.includeInactive && !isAgencyManager(input.actorRole)) throw new ForbiddenError()
    const tenantId = await maintenanceProviderTenant(this.tickets, input, input.ticketId)
    if (this.reviews && canReadProviderRatings(input, tenantId))
      return input.ticketId
        ? this.rankedPage(this.reviews, tenantId, input)
        : this.ratedPage(this.reviews, tenantId, input)

    const page = await this.repository.list(tenantId, input)
    return { ...page, items: page.items.map((item) => ({ ...item, rating: null })) }
  }

  private async ratedPage(
    reviews: MaintenanceProviderReviews,
    tenantId: string,
    input: ListMaintenanceProvidersInput,
  ): Promise<MaintenanceProviderListPage> {
    const page = await this.repository.list(tenantId, input)
    const ratings = providerRatings(
      await reviews.summaries(
        reviewActorOf(input),
        page.items.map(({ id }) => id),
      ),
    )
    return {
      ...page,
      items: page.items.map((item) => ({
        ...item,
        rating: ratings.get(item.id) ?? providerRating(undefined),
      })),
    }
  }

  private async rankedPage(
    reviews: MaintenanceProviderReviews,
    tenantId: string,
    input: ListMaintenanceProvidersInput,
  ): Promise<MaintenanceProviderListPage> {
    const candidates = await this.repository.listCandidates(tenantId, input)
    const ratings = providerRatings(
      await reviews.summaries(
        reviewActorOf(input),
        candidates.map(({ id }) => id),
      ),
    )
    const ranked = rankProvidersByRating(candidates, ratings)
    const pageSize = input.pageSize ?? 5
    const page = clampProviderPage(ranked.length, input.page ?? 1, pageSize)
    const pageIds = ranked.slice((page - 1) * pageSize, page * pageSize)
    const rows = new Map(
      (await this.repository.findMany(tenantId, pageIds)).map((row) => [row.id, row]),
    )
    const items = pageIds.flatMap((id) => {
      const row = rows.get(id)
      return row ? [{ ...row, rating: ratings.get(id) ?? providerRating(undefined) }] : []
    })

    return { items, totalCount: ranked.length, page, pageSize }
  }
}
