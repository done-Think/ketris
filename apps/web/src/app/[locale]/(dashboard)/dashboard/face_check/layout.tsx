import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'

import { ScopedMessages } from '@/i18n/scoped-messages'
import { privateMetadata } from '@/i18n/seo'
import { getRequestSession } from '@server/auth/session/get-request-session'
import { AuthenticationUnavailable } from '@shared/components/layout/AuthenticationUnavailable'

export const metadata = privateMetadata

export default async function FaceCheckLayout({ children }: { children: ReactNode }) {
  const session = await getRequestSession()
  if (session?.authUnavailable) return <AuthenticationUnavailable />
  if (session?.scope !== 'tenant' || !session.tenantId || !session.user.id) notFound()
  return <ScopedMessages namespaces={['face_check']}>{children}</ScopedMessages>
}
