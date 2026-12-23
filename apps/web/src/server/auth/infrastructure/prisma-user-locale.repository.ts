import type { AppLocale } from '@/i18n/types/locale.types'
import { prisma } from '@server/db/prisma'

import type { UserLocaleRepository } from '../application/ports/user-locale-repository.port'

export class PrismaUserLocaleRepository implements UserLocaleRepository {
  async saveLocale(userId: string, locale: AppLocale): Promise<void> {
    await prisma.user.updateMany({
      where: { id: userId, OR: [{ locale: null }, { locale: { not: locale } }] },
      data: { locale },
    })
  }
}
