import { cloneElement, type ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { getMessages } from 'next-intl/server'
import OwnerStatementLayout from '@/app/[locale]/(dashboard)/dashboard/owner-statement/layout'
import { ScopedMessages } from '@/i18n/scoped-messages'
import { defaultTimeZone, formats } from '@/i18n/formats'

import { ContractReviewInvite } from '../../../components/contract-review/ContractReviewInvite'

vi.unmock('next-intl')
vi.mock('next-intl/server', () => ({ getMessages: vi.fn() }))
vi.mock('@server/auth/session/require-dashboard-feature', () => ({
  requireDashboardFeature: vi.fn(),
}))

async function renderOwnerStatementRoute(locale: 'pt-BR' | 'en-US' | 'es-ES', children: ReactNode) {
  const namespaces = ['common', 'marketplace', 'dashboard', 'agenda', 'charges', 'contracts']
  const catalog = Object.fromEntries(
    await Promise.all(
      namespaces.map(async (namespace) => [
        namespace,
        (await import(`@/i18n/messages/${locale}/${namespace}.json`)).default,
      ]),
    ),
  )
  vi.mocked(getMessages).mockResolvedValueOnce(catalog)
  const route = await OwnerStatementLayout({ children })
  const provider = await ScopedMessages(route.props)
  const onError = vi.fn()
  render(cloneElement(provider, { locale, timeZone: defaultTimeZone, formats, onError }))
  return { onError }
}

describe('owner statement route review invite translations', () => {
  it.each(['pt-BR', 'en-US', 'es-ES'] as const)(
    'renders the contract review invite with the real route messages in %s',
    async (locale) => {
      const { onError } = await renderOwnerStatementRoute(
        locale,
        <ContractReviewInvite
          agencyName="Morada Prime"
          moment="PERIODIC"
          reviewableUntil="2099-01-15T03:00:00.000Z"
          testId="invite"
          onStart={vi.fn()}
        />,
      )
      expect(screen.getByRole('heading', { name: /Morada Prime/ })).toBeVisible()
      expect(onError).not.toHaveBeenCalled()
    },
  )
})
