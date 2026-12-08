// @vitest-environment node
import path from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

const fixtures = path.resolve(__dirname, '../../../../../cypress/fixtures')

describe('Cypress image fixtures', () => {
  it.each(['property.png', 'journey-photo.jpg'])(
    '%s is a real image sharp can decode',
    async (name) => {
      const image = sharp(path.join(fixtures, name))
      const { width, height } = await image.metadata()

      expect(width).toBeGreaterThan(0)
      expect(height).toBeGreaterThan(0)
      await expect(image.toBuffer()).resolves.toBeInstanceOf(Buffer)
    },
  )
})
