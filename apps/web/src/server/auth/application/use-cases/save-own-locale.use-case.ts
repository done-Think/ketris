import type { SaveOwnLocaleInput } from '../../types/use-case-inputs'
import type { UserLocaleRepository } from '../ports/user-locale-repository.port'

export class SaveOwnLocaleUseCase {
  constructor(private readonly locales: UserLocaleRepository) {}

  async execute(input: SaveOwnLocaleInput): Promise<void> {
    await this.locales.saveLocale(input.userId, input.locale)
  }
}
