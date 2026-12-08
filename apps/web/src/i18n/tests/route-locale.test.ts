import { describe, expect, it, vi } from 'vitest'

import PublicAddressPage, { generateMetadata } from '@/app/[locale]/(public)/p/[handle]/page'
import { isAppLocale } from '../routing'

const { resolve } = vi.hoisted(() => ({ resolve: vi.fn() }))

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: vi.fn(),
  permanentRedirect: vi.fn(),
  usePathname: vi.fn(),
  useRouter: vi.fn(),
  useParams: vi.fn(),
  useSearchParams: vi.fn(),
}))
vi.mock('@server/marketplace/container', () => ({
  marketplaceContainer: { profileAddressUseCase: { resolve } },
}))
vi.mock('react', async (importOriginal) => {
  const react = (await importOriginal<{ default: typeof import('react') }>()).default
  return {
    ...react,
    default: react,
    use: Reflect.get(react, 'use'),
    cache: <Callback>(callback: Callback) => callback,
  }
})
vi.mock('@modules/marketplace', () => ({
  AgencyPublicProfilePage: () => null,
  BrokerPublicProfilePage: () => null,
}))

describe('route locale', () => {
  it('accepts only the three app locales', () => {
    for (const locale of ['pt-BR', 'en-US', 'es-ES']) expect(isAppLocale(locale)).toBe(true)
    for (const locale of ['pt', 'pt-br', 'xx-XX', '', undefined])
      expect(isAppLocale(locale)).toBe(false)
  })

  it.each([
    ['metadata', generateMetadata],
    ['page', PublicAddressPage],
  ] as const)('answers 404 for an unknown locale in the public address %s', async (_, render) => {
    await expect(
      render({ params: Promise.resolve({ handle: 'alysson', locale: 'xx-XX' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(resolve).not.toHaveBeenCalled()
  })
})
