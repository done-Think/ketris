import type { AddressCoordinates, AddressGeocoder, GeocodingAddress } from './address-geocoder.port'
import { normalizePostalCode } from '@shared/utils/postal-code'

type LocatedAddress = GeocodingAddress & {
  latitude: number | null
  longitude: number | null
  neighborhood?: string
  zipCode?: string
}

export function hasAddressCoordinates(value: {
  latitude: number | null
  longitude: number | null
}): value is AddressCoordinates {
  return (
    value.latitude !== null &&
    value.longitude !== null &&
    Number.isFinite(value.latitude) &&
    Math.abs(value.latitude) <= 90 &&
    Number.isFinite(value.longitude) &&
    Math.abs(value.longitude) <= 180
  )
}

export async function resolveAddressCoordinates<T extends LocatedAddress>(
  address: T | undefined,
  geocoder: AddressGeocoder,
  previous?: LocatedAddress | null,
): Promise<{ address: T | undefined; locationPending: boolean }> {
  if (!address) return { address: undefined, locationPending: false }
  const locationChanged =
    previous &&
    (['street', 'number', 'neighborhood', 'city', 'state', 'zipCode'] as const).some((field) =>
      field === 'zipCode'
        ? normalizePostalCode(address.zipCode ?? '') !== normalizePostalCode(previous.zipCode ?? '')
        : address[field] !== previous[field],
    )
  const staleCoordinates =
    locationChanged &&
    address.latitude === previous.latitude &&
    address.longitude === previous.longitude
  if (hasAddressCoordinates(address) && !staleCoordinates)
    return { address, locationPending: false }
  if (!locationChanged && previous && hasAddressCoordinates(previous)) {
    return {
      address: { ...address, latitude: previous.latitude, longitude: previous.longitude },
      locationPending: false,
    }
  }

  const location = await geocoder.locate(address)
  const coordinates = location.status === 'found' ? location.coordinates : null
  return {
    address: {
      ...address,
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
    },
    locationPending: location.status === 'unavailable',
  }
}
