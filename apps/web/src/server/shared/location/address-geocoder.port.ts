export interface GeocodingAddress {
  street: string
  number: string
  city: string
  state: string
  neighborhood?: string
  zipCode?: string
}

export interface AddressCoordinates {
  latitude: number
  longitude: number
}

export type AddressLocation =
  | { status: 'found'; coordinates: AddressCoordinates }
  | { status: 'notFound' }
  | { status: 'unavailable' }

export interface AddressGeocoder {
  locate(address: GeocodingAddress): Promise<AddressLocation>
}

export const unavailableAddressGeocoder: AddressGeocoder = {
  locate: async () => ({ status: 'unavailable' }),
}
