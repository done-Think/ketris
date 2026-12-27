import { defineRouting } from 'next-intl/routing'

import {
  localeCookieMaxAge,
  localeCookieName,
  localeCookiePath,
  localeCookieSameSite,
} from './locale-cookie'
import type { AppLocale } from './types/locale.types'

export const locales = ['pt-BR', 'en-US', 'es-ES'] as const
export const defaultLocale: AppLocale = 'pt-BR'

export const routing = defineRouting({
  locales,
  defaultLocale,
  localeDetection: true,
  localeCookie: {
    name: localeCookieName,
    maxAge: localeCookieMaxAge,
    path: localeCookiePath,
    sameSite: localeCookieSameSite,
  },
  localePrefix: {
    mode: 'always',
    prefixes: {
      'pt-BR': '/pt',
      'en-US': '/en',
      'es-ES': '/es',
    },
  },
  pathnames: {
    '/': '/',
    '/p/[handle]': '/@[handle]',
    '/login': '/login',
    '/register': '/register',
    '/register/details': '/register/details',
    '/forgot-password': '/forgot-password',
    '/confirm-email-change': '/confirm-email-change',
    '/invite': '/invite',
    '/crm': '/crm',
    '/crm/contacts': '/crm/contacts',
    '/crm/opportunities/[id]': '/crm/opportunities/[id]',
    '/dashboard': '/dashboard',
    '/dashboard/agenda': '/dashboard/agenda',
    '/dashboard/contracts': '/dashboard/contracts',
    '/dashboard/contracts/[id]': '/dashboard/contracts/[id]',
    '/dashboard/contracts/new': '/dashboard/contracts/new',
    '/dashboard/finance': '/dashboard/finance',
    '/dashboard/finance/charges': '/dashboard/finance/charges',
    '/dashboard/finance/charges/[id]': '/dashboard/finance/charges/[id]',
    '/dashboard/face_check': '/dashboard/face_check',
    '/dashboard/face_check/my-verifications': '/dashboard/face_check/my-verifications',
    '/dashboard/face_check/my-verifications/[id]': '/dashboard/face_check/my-verifications/[id]',
    '/dashboard/face_check/sessions': '/dashboard/face_check/sessions',
    '/dashboard/face_check/sessions/[id]': '/dashboard/face_check/sessions/[id]',
    '/dashboard/face_check/settings': '/dashboard/face_check/settings',
    '/face_check/verify/[token]': '/face_check/verify/[token]',
    '/dashboard/maintenance': '/dashboard/maintenance',
    '/dashboard/import': '/dashboard/import',
    '/dashboard/owner-statement': '/dashboard/owner-statement',
    '/dashboard/leads': '/dashboard/leads',
    '/dashboard/maintenance/[id]': '/dashboard/maintenance/[id]',
    '/dashboard/properties': '/dashboard/properties',
    '/dashboard/properties/[id]': '/dashboard/properties/[id]',
    '/dashboard/properties/[id]/edit': '/dashboard/properties/[id]/edit',
    '/dashboard/properties/new': '/dashboard/properties/new',
    '/dashboard/plan': '/dashboard/plan',
    '/dashboard/profile': '/dashboard/profile',
    '/dashboard/proposals': '/dashboard/proposals',
    '/dashboard/public-profile': '/dashboard/public-profile',
    '/dashboard/public-profile/agency': '/dashboard/public-profile/agency',
    '/dashboard/team': '/dashboard/team',
    '/platform': '/platform',
    '/platform/admins': '/platform/admins',
    '/platform/admins/new': '/platform/admins/new',
    '/platform/finance': '/platform/finance',
    '/platform/login': '/platform/login',
    '/platform/plans': '/platform/plans',
    '/platform/reviews': '/platform/reviews',
    '/platform/system': '/platform/system',
    '/platform/tenants/[id]': '/platform/tenants/[id]',
    '/platform/tenants': '/platform/tenants',
    '/platform/tenants/new': '/platform/tenants/new',
    '/public-profile/agency/edit-preview': '/public-profile/agency/edit-preview',
    '/public-profile/edit-preview': '/public-profile/edit-preview',
    '/properties': {
      'pt-BR': '/imoveis',
      'en-US': '/properties',
      'es-ES': '/inmuebles',
    },
    '/properties/[id]': {
      'pt-BR': '/imoveis/[id]',
      'en-US': '/properties/[id]',
      'es-ES': '/inmuebles/[id]',
    },
    '/favorites': {
      'pt-BR': '/favoritos',
      'en-US': '/favorites',
      'es-ES': '/favoritos',
    },
    '/brokers': {
      'pt-BR': '/corretores',
      'en-US': '/brokers',
      'es-ES': '/corredores',
    },
    '/brokers/[id]': {
      'pt-BR': '/corretores/[id]',
      'en-US': '/brokers/[id]',
      'es-ES': '/corredores/[id]',
    },
    '/privacy': {
      'pt-BR': '/privacidade',
      'en-US': '/privacy',
      'es-ES': '/privacidad',
    },
    '/agencies': {
      'pt-BR': '/imobiliarias',
      'en-US': '/agencies',
      'es-ES': '/inmobiliarias',
    },
    '/agencies/[id]': {
      'pt-BR': '/imobiliarias/[id]',
      'en-US': '/agencies/[id]',
      'es-ES': '/inmobiliarias/[id]',
    },
    '/agencies/[id]/[creci]': {
      'pt-BR': '/imobiliarias/[id]/[creci]',
      'en-US': '/agencies/[id]/[creci]',
      'es-ES': '/inmobiliarias/[id]/[creci]',
    },
    '/visit-review/[token]': '/visit-review/[token]',
  },
})

export function isAppLocale(locale: string | undefined): locale is AppLocale {
  return locales.some((candidate) => candidate === locale)
}

export function resolveLocale(locale: string | undefined): AppLocale {
  return isAppLocale(locale) ? locale : defaultLocale
}
