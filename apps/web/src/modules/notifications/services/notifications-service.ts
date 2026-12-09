import { BaseService } from '@shared/lib/api/base-service'

import type {
  NotificationPreferenceApi,
  NotificationPreferencesResponse,
  NotificationsResponse,
} from '../types/notification'

export class NotificationsService extends BaseService {
  private readonly path = '/notifications'

  /** Bound to the session token so a stale session never leaks another person's notices. */
  list(accessToken: string, signal: AbortSignal): Promise<NotificationsResponse> {
    return this.http.get<NotificationsResponse>(this.path, {
      signal,
      headers: { Authorization: `Bearer ${accessToken}` },
      sessionAccessToken: accessToken,
    })
  }

  markRead(ids: string[] | 'all'): Promise<void> {
    return this.http.post<void>(`${this.path}/read`, { ids })
  }

  listPreferences(): Promise<NotificationPreferencesResponse> {
    return this.http.get<NotificationPreferencesResponse>(`${this.path}/preferences`)
  }

  savePreference(preference: NotificationPreferenceApi): Promise<NotificationPreferenceApi> {
    return this.http.put<NotificationPreferenceApi>(`${this.path}/preferences`, preference)
  }
}

export const notificationsService = new NotificationsService()
