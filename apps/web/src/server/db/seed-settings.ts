import { normalizeEmail } from '../shared/normalize-email'

export function readSeedSettings(environment: Readonly<Record<string, string | undefined>>) {
  if (
    (environment.NODE_ENV === 'production' || environment.VERCEL_ENV === 'production') &&
    environment.KETRIS_ALLOW_PRODUCTION_SEED !== '1'
  ) {
    throw new Error('Seed em produção exige KETRIS_ALLOW_PRODUCTION_SEED=1.')
  }

  const email = normalizeEmail(environment.PLATFORM_ADMIN_EMAIL ?? '')
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Defina PLATFORM_ADMIN_EMAIL com um e-mail válido antes de rodar o seed.')
  }

  return { email, name: environment.PLATFORM_ADMIN_NAME || 'Admin Ketris' }
}
