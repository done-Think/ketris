import { captureException } from '@sentry/nextjs'
import type { PublicPropertyRepository } from '../ports/public-property-repository.port'
import type { SearchPropertiesInput, SearchPropertiesOutput } from '../../types/use-case-inputs'
import type { ResolvePublishedPropertyLocationsUseCase } from './resolve-published-property-locations.use-case'

export type DeferredTask = (task: () => Promise<unknown>) => void

function runInBackground(task: () => Promise<unknown>) {
  void task().catch(captureException)
}

export class SearchPropertiesUseCase {
  constructor(
    private readonly propertyRepository: PublicPropertyRepository,
    private readonly locations?: ResolvePublishedPropertyLocationsUseCase,
  ) {}

  // The external geocoder never sits on the response path: results are returned at once and the
  // missing coordinates are resolved by `defer` (the route passes `after`), then picked up by the
  // client's polling while `mapLocationsPending` is set.
  async execute(
    { page, pageSize, ...filters }: SearchPropertiesInput,
    defer: DeferredTask = runInBackground,
  ): Promise<SearchPropertiesOutput> {
    const result = await this.propertyRepository.search(filters, { page, pageSize })
    const missing = result.items
      .filter((item) => item.latitude === null || item.longitude === null)
      .map(({ id }) => id)
    const pending = (await this.locations?.hasPending(missing)) ?? false
    if (pending) defer(() => this.locations!.execute(missing))

    return { ...result, page, pageSize, ...(pending ? { mapLocationsPending: true } : {}) }
  }
}
