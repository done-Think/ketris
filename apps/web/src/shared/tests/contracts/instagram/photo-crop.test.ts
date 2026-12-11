import { describe, expect, it } from 'vitest'
import {
  adjustInstagramCrop,
  getInstagramCropRectangle,
  getInstagramAspectRatio,
  getInstagramOutputSize,
} from '@shared/contracts/instagram/photo-crop'

describe('Instagram crop geometry shared by preview and server', () => {
  it.each([
    [1600, 900, { x: 0, y: 0.5, zoom: 1 }, { left: 0, top: 0, width: 900, height: 900 }],
    [1600, 900, { x: 1, y: 0.5, zoom: 1 }, { left: 700, top: 0, width: 900, height: 900 }],
    [900, 1200, { x: 0.5, y: 1, zoom: 1 }, { left: 0, top: 300, width: 900, height: 900 }],
    [1000, 1000, { x: 1, y: 0, zoom: 2 }, { left: 500, top: 0, width: 500, height: 500 }],
    [101, 81, { x: 1, y: 1, zoom: 3 }, { left: 74, top: 54, width: 27, height: 27 }],
  ] as const)(
    'keeps a square crop inside %sx%s at the chosen position',
    (width, height, crop, expected) => {
      expect(getInstagramCropRectangle(width, height, crop)).toEqual(expected)
    },
  )
  it.each([
    { x: -0.1, y: 0.5, zoom: 1 },
    { x: 1.1, y: 0.5, zoom: 1 },
    { x: 0.5, y: NaN, zoom: 1 },
    { x: 0.5, y: 0.5, zoom: 0.9 },
    { x: 0.5, y: 0.5, zoom: 4 },
  ])('rejects invalid coordinates %j', (crop) => {
    expect(() => getInstagramCropRectangle(100, 100, crop)).toThrow()
  })
})

describe('Publication proportions', () => {
  it.each([
    [1200, 800, 1.5, 1080, 720],
    [1200, 900, 4 / 3, 1080, 810],
    [1600, 900, 1080 / 608, 1080, 608],
    [900, 1200, 0.8, 1080, 1350],
    [2400, 1000, 1080 / 566, 1080, 566],
    [900, 900, 1, 1080, 1080],
  ])(
    'uses valid output dimensions for %sx%s',
    (width, height, ratio, outputWidth, outputHeight) => {
      expect(getInstagramAspectRatio({ width, height })).toBe(ratio)
      expect(getInstagramOutputSize(ratio)).toEqual({ width: outputWidth, height: outputHeight })
      expect(outputWidth / outputHeight).toBeGreaterThanOrEqual(0.8)
      expect(outputWidth / outputHeight).toBeLessThanOrEqual(1.91)
    },
  )

  it.each([
    [1200, 800, 1.5, { left: 0, top: 0, width: 1200, height: 800 }],
    [1200, 900, 4 / 3, { left: 0, top: 0, width: 1200, height: 900 }],
    [900, 1200, 0.8, { left: 0, top: 38, width: 900, height: 1125 }],
    [900, 1200, 1.5, { left: 0, top: 300, width: 900, height: 600 }],
  ] as const)(
    'preserves the maximum area of %sx%s at ratio %s',
    (width, height, aspectRatio, expected) => {
      expect(
        getInstagramCropRectangle(width, height, { x: 0.5, y: 0.5, zoom: 1, aspectRatio }),
      ).toEqual(expected)
    },
  )

  it.each([0.8, 1.5, 1080 / 608, 1080 / 566])(
    'keeps all corners inside the photo at ratio %s',
    (aspectRatio) => {
      for (const size of [
        { width: 1600, height: 900 },
        { width: 900, height: 1200 },
      ]) {
        for (const corner of ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const) {
          for (const delta of [-10000, 10000]) {
            const crop = adjustInstagramCrop(
              size,
              { x: 0.5, y: 0.5, zoom: 1, aspectRatio },
              delta,
              delta,
              corner,
            )
            const rect = getInstagramCropRectangle(size.width, size.height, crop)
            expect(crop.zoom).toBeGreaterThanOrEqual(1)
            expect(crop.zoom).toBeLessThanOrEqual(3)
            expect(rect.left).toBeGreaterThanOrEqual(0)
            expect(rect.top).toBeGreaterThanOrEqual(0)
            expect(rect.left + rect.width).toBeLessThanOrEqual(size.width)
            expect(rect.top + rect.height).toBeLessThanOrEqual(size.height)
            expect(Math.abs(rect.width - rect.height * aspectRatio)).toBeLessThanOrEqual(1.5)
          }
        }
      }
    },
  )
})

describe('Inline crop resizing', () => {
  it.each(['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const)(
    'anchors the opposite corner when resizing %s',
    (corner) => {
      const size = { width: 1600, height: 900 }
      const crop = { x: 0.5, y: 0.5, zoom: 1 }
      const right = corner.endsWith('Right')
      const bottom = corner.startsWith('bottom')
      const next = adjustInstagramCrop(size, crop, right ? -300 : 300, bottom ? -300 : 300, corner)
      const rect = getInstagramCropRectangle(size.width, size.height, next)
      expect(rect.width).toBe(600)
      expect(rect.height).toBe(600)
      expect(right ? rect.left : rect.left + rect.width).toBe(right ? 350 : 1250)
      expect(bottom ? rect.top : rect.top + rect.height).toBe(bottom ? 0 : 900)
    },
  )

  it.each([
    [1600, 900],
    [1200, 900],
    [900, 1200],
    [1000, 1000],
    [101, 81],
  ])('clamps all handles to the %sx%s photo and zoom limit', (width, height) => {
    const size = { width, height }
    for (const corner of ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const) {
      for (const delta of [-10000, 10000]) {
        const crop = adjustInstagramCrop(size, { x: 0.5, y: 0.5, zoom: 1 }, delta, delta, corner)
        const rect = getInstagramCropRectangle(width, height, crop)
        expect(crop.zoom).toBeGreaterThanOrEqual(1)
        expect(crop.zoom).toBeLessThanOrEqual(3)
        expect(rect.width).toBe(rect.height)
        expect(rect.left).toBeGreaterThanOrEqual(0)
        expect(rect.top).toBeGreaterThanOrEqual(0)
        expect(rect.left + rect.width).toBeLessThanOrEqual(width)
        expect(rect.top + rect.height).toBeLessThanOrEqual(height)
      }
    }
  })
})
