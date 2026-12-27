import type { ReactNode } from 'react'
import type { SvgIconComponent } from '@mui/icons-material'

export type NavigationItem = {
  label: 'overview' | 'tenants' | 'users' | 'plans' | 'finance' | 'moderation' | 'system' | 'logs'
  icon: SvgIconComponent
  href?:
    | '/platform'
    | '/platform/tenants'
    | '/platform/plans'
    | '/platform/finance'
    | '/platform/reviews'
    | '/platform/system'
    | '/platform/admins'
    | '/platform/admins/new'
  requiresModeration?: boolean
}

export type PlatformShellProps = {
  children: ReactNode
}

export type PlatformPageLayoutProps = {
  title: string
  subtitle?: string
  action?: ReactNode
  back?: { href: '/platform/tenants'; label: string }
  children: ReactNode
}
