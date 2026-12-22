import type { MaintenancePrepareUploadResponseDTO } from '@shared/types/generated/maintenance/dto'
import { BaseService } from '@shared/lib/api/base-service'
import { fetchAllPages, totalPagesOf } from '@shared/lib/api/fetch-all-pages'
import { HttpClient, httpClient } from '@shared/lib/api/http-client'
import { uploadToSignedUrl } from '@shared/lib/api/signed-upload'
import type {
  CreateMaintenanceProviderPayload,
  MaintenanceProviderFilters,
  MaintenanceProviderOption,
  MaintenanceProviderReviews,
  MaintenanceProvidersResponse,
  UpdateMaintenanceProviderPayload,
} from '../types/maintenance-provider'
import type {
  MaintenanceAction,
  MaintenanceOptions,
  MaintenanceUserLinkInput,
} from '../types/service'
import { maintenanceFileSha256, validateMaintenanceFile } from '../utils/maintenance-file'
import type {
  MaintenanceTicketReview,
  MaintenanceTicketReviewPayload,
  MaintenanceTicketReviewResponse,
  MaintenanceTicketReviewStatus,
} from '../types/maintenance-review'

import type {
  ApiMaintenanceActivity,
  ApiMaintenanceAttachment,
  ApiMaintenanceTicket,
  ApiMaintenanceTicketListItem,
  CreateMaintenanceTicketPayload,
  ListMaintenanceTicketsResponse,
  MaintenanceActivitiesResponse,
  MaintenanceActivityResponse,
  MaintenanceTicketListFilters,
  MaintenanceTicketResponse,
  UpdateMaintenanceTicketPayload,
  UploadMaintenanceTicketAttachmentResponse,
} from '../types/service'

export class MaintenanceService extends BaseService {
  private readonly path = '/maintenance/tickets'

  constructor(
    client: HttpClient = httpClient,
    private readonly storage = new HttpClient(''),
  ) {
    super(client)
  }

  list(filters: MaintenanceTicketListFilters = {}): Promise<ListMaintenanceTicketsResponse> {
    const params = {
      ...(filters.locale ? { locale: filters.locale } : {}),
      ...(filters.archived ? { archived: 'true' } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.priority ? { priority: filters.priority } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.propertyId ? { propertyId: filters.propertyId } : {}),
      ...(filters.contractId ? { contractId: filters.contractId } : {}),
      ...(filters.search ? { search: filters.search } : {}),
      ...(filters.page ? { page: String(filters.page) } : {}),
      ...(filters.pageSize ? { pageSize: String(filters.pageSize) } : {}),
    }

    return this.http.get<ListMaintenanceTicketsResponse>(this.path, { params })
  }

  listContractTickets(
    contractId: string,
    locale: MaintenanceTicketListFilters['locale'],
  ): Promise<ApiMaintenanceTicketListItem[]> {
    return fetchAllPages((page) =>
      this.list({ locale, contractId, page, pageSize: 100 }).then((result) => ({
        items: result.items,
        totalPages: totalPagesOf(result.totalCount, result.items.length),
      })),
    )
  }

  get(id: string): Promise<ApiMaintenanceTicket> {
    return this.http
      .get<MaintenanceTicketResponse>(`${this.path}/${id}`)
      .then((data) => data.ticket)
  }

  create(payload: CreateMaintenanceTicketPayload): Promise<ApiMaintenanceTicket> {
    return this.http.post<MaintenanceTicketResponse>(this.path, payload).then((data) => data.ticket)
  }

  update(id: string, payload: UpdateMaintenanceTicketPayload): Promise<ApiMaintenanceTicket> {
    return this.http
      .patch<MaintenanceTicketResponse>(`${this.path}/${id}`, payload)
      .then((data) => data.ticket)
  }

  remove(id: string): Promise<void> {
    return this.http.delete<void>(`${this.path}/${id}`)
  }

  resolve(id: string): Promise<ApiMaintenanceTicket> {
    return this.http
      .post<MaintenanceTicketResponse>(`${this.path}/${id}/resolve`)
      .then((data) => data.ticket)
  }

  addNote(id: string, message: string): Promise<ApiMaintenanceActivity> {
    return this.http
      .post<MaintenanceActivityResponse>(`${this.path}/${id}/notes`, { message })
      .then((data) => data.activity)
  }

  listActivities(id: string): Promise<ApiMaintenanceActivity[]> {
    return this.http
      .get<MaintenanceActivitiesResponse>(`${this.path}/${id}/activities`)
      .then((data) => data.activities)
  }

  async uploadAttachment(id: string, file: File): Promise<ApiMaintenanceAttachment> {
    validateMaintenanceFile(file)
    const prepared = await this.http.post<MaintenancePrepareUploadResponseDTO>(
      `${this.path}/${id}/attachments/upload`,
      {
        filename: file.name,
        size: file.size,
        contentType: file.type,
        sha256: await maintenanceFileSha256(file),
      },
    )
    await uploadToSignedUrl(this.storage, prepared.upload, file)
    return this.http
      .post<UploadMaintenanceTicketAttachmentResponse>(`${this.path}/${id}/attachments/complete`, {
        token: prepared.token,
      })
      .then((data) => data.attachment)
  }

  options(): Promise<MaintenanceOptions> {
    return this.http.get('/maintenance/options')
  }

  act(id: string, action: MaintenanceAction): Promise<ApiMaintenanceTicket> {
    return this.http
      .post<MaintenanceTicketResponse>(`${this.path}/${id}/actions`, action)
      .then((data) => data.ticket)
  }

  getProviderReviews(providerId: string): Promise<MaintenanceProviderReviews> {
    return this.http.get<MaintenanceProviderReviews>(`/maintenance/providers/${providerId}/reviews`)
  }

  listProviders(filters: MaintenanceProviderFilters = {}): Promise<MaintenanceProvidersResponse> {
    const params = {
      ...filters,
      includeInactive:
        filters.includeInactive === undefined ? undefined : String(filters.includeInactive),
    }
    return this.http.get('/maintenance/providers', { params })
  }

  createProvider(payload: CreateMaintenanceProviderPayload): Promise<MaintenanceProviderOption> {
    return this.http
      .post<{ provider: MaintenanceProviderOption }>('/maintenance/providers', payload)
      .then((data) => data.provider)
  }

  updateProvider(
    id: string,
    payload: UpdateMaintenanceProviderPayload,
  ): Promise<MaintenanceProviderOption> {
    return this.http
      .patch<{ provider: MaintenanceProviderOption }>(`/maintenance/providers/${id}`, payload)
      .then((data) => data.provider)
  }

  getReview(ticketId: string): Promise<MaintenanceTicketReviewStatus> {
    return this.http.get<MaintenanceTicketReviewStatus>(`${this.path}/${ticketId}/review`)
  }

  rateTicket(
    ticketId: string,
    payload: MaintenanceTicketReviewPayload,
  ): Promise<MaintenanceTicketReview> {
    return this.http
      .post<MaintenanceTicketReviewResponse>(`${this.path}/${ticketId}/review`, payload)
      .then((data) => data.review)
  }

  updateReview(
    ticketId: string,
    payload: MaintenanceTicketReviewPayload,
  ): Promise<MaintenanceTicketReview> {
    return this.http
      .patch<MaintenanceTicketReviewResponse>(`${this.path}/${ticketId}/review`, payload)
      .then((data) => data.review)
  }

  linkUsers(input: MaintenanceUserLinkInput): Promise<void> {
    return this.http.post('/maintenance/links', input)
  }
}

export const maintenanceService = new MaintenanceService()
