import { describe, expect, it } from 'vitest'

import openApi from '../../../../openapi.json'

import enUS from '@/i18n/messages/en-US/dashboard.json'
import esES from '@/i18n/messages/es-ES/dashboard.json'
import ptBR from '@/i18n/messages/pt-BR/dashboard.json'

import { notificationKinds } from '../types/notification'
import { notificationMessageKeys } from '../utils/notification-message-keys'

const catalogs = { 'pt-BR': ptBR, 'en-US': enUS, 'es-ES': esES }

describe('notificationMessageKeys', () => {
  it('knows every notification kind the API sends', () => {
    expect([...notificationKinds].sort()).toEqual(
      [...openApi.components.schemas.NotificationKind.enum].sort(),
    )
  })

  it.each(Object.entries(catalogs))(
    'has a title, a message and a preference label for every kind in %s',
    (_locale, catalog) => {
      const { events, preferences } = catalog.notificationsCenter
      for (const kind of notificationKinds) {
        const event = events[notificationMessageKeys[kind] as keyof typeof events]
        expect(event, kind).toEqual({ title: expect.any(String), message: expect.any(String) })
        expect(preferences.kinds[kind], kind).toEqual(expect.any(String))
      }
    },
  )
})
