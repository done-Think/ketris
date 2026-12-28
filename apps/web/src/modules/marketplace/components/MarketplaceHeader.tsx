'use client'

import { useContext, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'

import { useRouter } from '@/i18n/navigation'
import { HomeHeader, ProfileModal } from '@shared/components/layout'
import { clearClientSession } from '@shared/lib/auth/clear-client-session'
import { LogoutToMarketplaceContext } from '@shared/lib/auth/logout-to-marketplace-context'
import type { LocalizedStringHref } from '@shared/types/localized-href'

import { profileActions } from '../config/profile-actions'
import { useMarketplaceNavigation } from '../hooks/use-marketplace-navigation'
import type { MarketplaceHeaderProps } from '../types/marketplace-header'
import type { ProfileActionTranslationKey } from '../types/user-profile'

function getSwitchModeAction(role: string | undefined): {
  href: LocalizedStringHref
  labelKey: ProfileActionTranslationKey
} | null {
  if (role === 'OWNER') {
    return null
  }

  if (role === 'AGENT') {
    return {
      href: '/register/details?profile=agency' as LocalizedStringHref,
      labelKey: 'createAgency',
    }
  }

  return {
    href: '/register/details?profile=broker' as LocalizedStringHref,
    labelKey: 'becomeBroker',
  }
}

export function MarketplaceHeader({ activeItemId }: MarketplaceHeaderProps) {
  const logoutToMarketplace = useContext(LogoutToMarketplaceContext)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const profileButtonRef = useRef<HTMLButtonElement>(null)
  const tProfileActions = useTranslations('marketplace.profile.actions')
  const router = useRouter()
  const { data: session, status } = useSession()
  const { homeNavigationItems } = useMarketplaceNavigation()
  const navigationItems = homeNavigationItems.map((item) => ({
    ...item,
    active: item.id === activeItemId,
  }))

  const userProfile =
    status === 'authenticated' && session?.user
      ? {
          name: session.user.name ?? session.user.email ?? '',
          email: session.user.email ?? '',
          avatar: session.user.image ?? undefined,
          role: session.role,
        }
      : undefined
  const isGuest = status === 'unauthenticated'
  const isAuthenticatedUser = Boolean(userProfile)

  const translatedProfileActions = useMemo(() => {
    if (!isAuthenticatedUser) return []

    return profileActions.flatMap((action) => {
      const switchModeAction =
        action.labelKey === 'switchMode' ? getSwitchModeAction(session?.role) : undefined

      if (switchModeAction === null) return []

      const labelKey = switchModeAction?.labelKey ?? action.labelKey

      return {
        ...action,
        href: switchModeAction?.href ?? action.href,
        label: tProfileActions(labelKey),
        onClick:
          action.labelKey === 'signOut'
            ? async () => {
                if (logoutToMarketplace) return logoutToMarketplace()
                await clearClientSession({ reason: 'manual' })
                router.replace('/')
                router.refresh()
              }
            : undefined,
      }
    })
  }, [isAuthenticatedUser, router, session?.role, tProfileActions, logoutToMarketplace])

  return (
    <>
      <HomeHeader
        navigationItems={navigationItems}
        profileButtonRef={profileButtonRef}
        userProfile={userProfile}
        onToggleProfile={userProfile ? () => setIsProfileOpen((current) => !current) : undefined}
        isSessionLoading={status === 'loading'}
        showSignIn={isGuest}
        showLanguageSelector={isGuest}
      />

      {userProfile ? (
        <ProfileModal
          open={isProfileOpen}
          anchorRef={profileButtonRef}
          actions={translatedProfileActions}
          userProfile={userProfile}
          persistLocale={session?.scope === 'tenant'}
          onClose={() => setIsProfileOpen(false)}
        />
      ) : null}
    </>
  )
}
