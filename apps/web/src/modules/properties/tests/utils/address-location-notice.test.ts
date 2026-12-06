import { describe, expect, it } from 'vitest'

import { addressLocationNotice } from '../../utils/property-adapter'
import { editableProperty } from '../fixtures/editable-property'

const address = editableProperty.address!
const withoutCoordinates = { ...address, latitude: null, longitude: null }

describe('addressLocationNotice', () => {
  it.each([
    ['pending', withoutCoordinates, true, 'addressLocationPending'],
    ['not found', withoutCoordinates, false, 'addressLocationUnavailable'],
    ['located', { ...address, latitude: -25.4, longitude: -49.2 }, false, null],
    ['without address', null, true, null],
  ] as const)(
    'returns the notice for a %s location',
    (_, savedAddress, locationPending, notice) => {
      expect(
        addressLocationNotice({ ...editableProperty, address: savedAddress, locationPending }),
      ).toBe(notice)
    },
  )
})
