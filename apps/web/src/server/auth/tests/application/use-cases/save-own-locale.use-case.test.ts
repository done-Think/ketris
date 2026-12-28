import { describe, expect, it, vi } from 'vitest'

import type { UserLocaleRepository } from '../../../application/ports/user-locale-repository.port'
import { SaveOwnLocaleUseCase } from '../../../application/use-cases/save-own-locale.use-case'

describe('SaveOwnLocaleUseCase', () => {
  it('stores the language the user picked', async () => {
    const locales: UserLocaleRepository = { saveLocale: vi.fn().mockResolvedValue(undefined) }

    await new SaveOwnLocaleUseCase(locales).execute({ userId: 'user-1', locale: 'en-US' })

    expect(locales.saveLocale).toHaveBeenCalledWith('user-1', 'en-US')
  })
})
