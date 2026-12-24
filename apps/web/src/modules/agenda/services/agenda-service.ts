import type { AgendaPropertyOptionsResponseDTO } from '@shared/types/generated/agenda/http'
import type { ListUsersResponseDTO } from '@shared/types/generated/auth/http'
import { BaseService } from '@shared/lib/api/base-service'
import { fetchAllPages, totalPagesOf } from '@shared/lib/api/fetch-all-pages'
import type { AgendaEventNotificationSource } from '../types/dashboard-agenda-notifications'
import type {
  AgendaChargeApi,
  AgendaMaintenanceApi,
  AgendaPage,
} from '../types/agenda-organization'

import type {
  AgendaEventApi,
  AgendaAgentOption,
  AgendaEventReadApi,
  AgendaEventResponse,
  AgendaEventsResponse,
  CreateAgendaEventPayload,
  CancelAgendaEventPayload,
  AgendaVisitReviewInvitation,
  AgendaVisitReviewInvitationResponse,
  RecordAgendaEventOutcomePayload,
  RescheduleAgendaEventPayload,
  UpdateAgendaEventPayload,
} from '../types/agenda-event'

export class AgendaService extends BaseService {
  private readonly path = '/agenda/events'
  listProperties(search: string, page = 1): Promise<AgendaPropertyOptionsResponseDTO> {
    return this.http.get('/agenda/properties', { params: { search, page, pageSize: 25 } })
  }
  async listAgents(): Promise<AgendaAgentOption[]> {
    const users = await fetchAllPages((page) =>
      this.http
        .get<ListUsersResponseDTO>('/auth/users', { params: { page, pageSize: 100 } })
        .then((result) => ({
          items: result.users,
          totalPages: totalPagesOf(result.total, result.pageSize),
        })),
    )
    return users
      .filter((user) => user.role === 'AGENT' && user.active && !user.pendingApproval)
      .map(({ id, name }) => ({ id, name }))
  }

  listCharges(): Promise<AgendaChargeApi[]> {
    return this.listAll<AgendaChargeApi>('/financial/charges')
  }

  listMaintenance(): Promise<AgendaMaintenanceApi[]> {
    return this.listAll<AgendaMaintenanceApi>('/maintenance/tickets')
  }

  private listAll<T>(path: string): Promise<T[]> {
    return fetchAllPages((page) =>
      this.http.get<AgendaPage<T>>(path, { params: { page, pageSize: 100 } }).then((result) => ({
        items: result.items,
        totalPages: totalPagesOf(result.totalCount, result.items.length),
      })),
    )
  }

  /** Dashboard notifications: bound to the session token so a stale session never leaks events. */
  listNotificationSources(
    from: string,
    to: string,
    accessToken: string,
    signal: AbortSignal,
  ): Promise<AgendaEventNotificationSource[]> {
    return this.http
      .get<AgendaEventsResponse>(this.path, {
        params: { from, to },
        signal,
        headers: { Authorization: `Bearer ${accessToken}` },
        sessionAccessToken: accessToken,
      })
      .then((data) => data.events.flatMap((event) => ('participantName' in event ? [event] : [])))
  }

  list(from: string, to: string): Promise<AgendaEventReadApi[]> {
    return this.http
      .get<AgendaEventsResponse>(this.path, { params: { from, to } })
      .then((data) => data.events)
  }

  create(payload: CreateAgendaEventPayload): Promise<AgendaEventApi> {
    return this.http.post<AgendaEventResponse>(this.path, payload).then((data) => data.event)
  }

  update(id: string, payload: UpdateAgendaEventPayload): Promise<AgendaEventApi> {
    return this.http
      .patch<AgendaEventResponse>(`${this.path}/${id}`, payload)
      .then((data) => data.event)
  }

  reschedule(id: string, payload: RescheduleAgendaEventPayload): Promise<AgendaEventApi> {
    return this.http
      .post<AgendaEventResponse>(`${this.path}/${id}/reschedule`, payload)
      .then((data) => data.event)
  }

  cancel(id: string, payload: CancelAgendaEventPayload): Promise<AgendaEventApi> {
    return this.http
      .post<AgendaEventResponse>(`${this.path}/${id}/cancel`, payload)
      .then((data) => data.event)
  }

  recordOutcome(id: string, payload: RecordAgendaEventOutcomePayload): Promise<AgendaEventApi> {
    return this.http
      .post<AgendaEventResponse>(`${this.path}/${id}/outcome`, payload)
      .then((data) => data.event)
  }

  getReviewInvitation(id: string): Promise<AgendaVisitReviewInvitation | null> {
    return this.http
      .get<AgendaVisitReviewInvitationResponse>(`${this.path}/${id}/review-invitation`)
      .then((data) => data.invitation)
  }
}

export const agendaService = new AgendaService()
