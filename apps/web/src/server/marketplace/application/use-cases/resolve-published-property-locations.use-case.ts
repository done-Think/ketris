import { captureException } from '@sentry/nextjs'
import {
  unavailableAddressGeocoder,
  type AddressGeocoder,
} from '@server/shared/location/address-geocoder.port'
import type { PublishedPropertyLocationRepository } from '../ports/published-property-location-repository.port'

export class ResolvePublishedPropertyLocationsUseCase {
  constructor(
    private readonly repository: PublishedPropertyLocationRepository,
    private readonly geocoder: AddressGeocoder,
  ) {}

  private readonly inFlight = new Set<string>()

  async hasPending(propertyIds: string[]): Promise<boolean> {
    if (!propertyIds.length || this.geocoder === unavailableAddressGeocoder) return false
    return (await this.repository.findCandidates(propertyIds, 1)).length > 0
  }

  async execute(propertyIds: string[]): Promise<{ changed: boolean; pending: boolean }> {
    if (!propertyIds.length || this.geocoder === unavailableAddressGeocoder)
      return { changed: false, pending: false }

    // Only addresses in the user's current results, at most two per response. Never scan the catalog.
    const candidates = await this.repository.findCandidates(propertyIds, 3)
    for (const candidate of candidates.slice(0, 2)) {
      // Polling requests overlap; geocoding the same address twice only burns the provider quota.
      if (this.inFlight.has(candidate.propertyId)) continue
      this.inFlight.add(candidate.propertyId)
      try {
        let coordinates = null
        try {
          const location = await this.geocoder.locate(candidate.address)
          if (location.status === 'found') coordinates = location.coordinates
        } catch (error) {
          captureException(error)
        }
        await this.repository.saveResult(candidate, coordinates)
      } finally {
        this.inFlight.delete(candidate.propertyId)
      }
    }
    // Re-read even after a compare-and-set conflict: another request may have changed the address.
    return { changed: candidates.length > 0, pending: candidates.length > 2 }
  }
}
