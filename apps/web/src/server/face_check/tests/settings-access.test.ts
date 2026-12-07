// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { buildVerificationUseCases } from '../verification/container-factory'
import { VerificationError } from '../verification/domain/verification-error'
import { verificationHarness } from './fixtures/verification-harness'

const input = {
  agencyName: 'Imobiliária',
  faceMatchThreshold: 0.8,
  maxAttempts: 4,
  allowGalleryUpload: false,
}

describe('update face check settings', () => {
  it('refuses an agent inside the use case with 403 FORBIDDEN', async () => {
    const harness = verificationHarness()
    const cases = buildVerificationUseCases({ ...harness.deps, actorRole: 'AGENT' })

    const error = await cases.updateSettingsUseCase.execute(input).catch((caught) => caught)

    expect(error).toBeInstanceOf(VerificationError)
    expect(error).toMatchObject({ code: 'FORBIDDEN', status: 403 })
    expect((await cases.getSettingsUseCase.execute()).maxAttempts).not.toBe(4)
  })

  it('refuses a candidate scope without an actor role', async () => {
    const harness = verificationHarness()
    const cases = buildVerificationUseCases({ ...harness.deps, actorRole: undefined })

    await expect(cases.updateSettingsUseCase.execute(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('saves the settings for the owner', async () => {
    const harness = verificationHarness()
    const cases = buildVerificationUseCases({ ...harness.deps, actorRole: 'OWNER' })

    await expect(cases.updateSettingsUseCase.execute(input)).resolves.toMatchObject({
      maxAttempts: 4,
      allowGalleryUpload: false,
    })
  })
})
