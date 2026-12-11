import { describe, expect, it } from 'vitest'

import { propertyMediaKeyFromUrl } from '../../public/property-media-key'

const origin = 'https://ketris.example'

describe('property media key from a media URL', () => {
  it.each([
    ['/api/properties/media/properties/tenant-1/photo.jpg', 'properties/tenant-1/photo.jpg'],
    [
      'https://ketris.example/api/properties/media/properties/tenant-1/a1b2-front_view.png',
      'properties/tenant-1/a1b2-front_view.png',
    ],
  ])('resolves %s to the stored key', (url, key) => {
    expect(propertyMediaKeyFromUrl(url, 'tenant-1', origin)).toBe(key)
  })
  it.each([
    'https://attacker.example/api/properties/media/properties/tenant-1/photo.jpg',
    '/api/properties/media/properties/tenant-2/photo.jpg',
    '/api/properties/media/properties/tenant-1/instagram/job/0.jpg',
    '/api/properties/media/properties/tenant-1/%2e%2e',
    '/api/properties/media/properties/tenant-1/%E0%A4%A',
    '/api/maintenance/media/properties/tenant-1/photo.jpg',
    '/api/properties/media/properties/tenant-1/',
  ])('returns null outside the tenant uploads: %s', (url) => {
    expect(propertyMediaKeyFromUrl(url, 'tenant-1', origin)).toBeNull()
  })
})
