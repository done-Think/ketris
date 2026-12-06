import { BaseService } from '@shared/lib/api/base-service'
import { fetchAllPages } from '@shared/lib/api/fetch-all-pages'

import type {
  Property,
  PropertyPage,
  PropertyOwnersResponse,
  PropertyBrokersResponse,
  PropertyBrokerOption,
  PropertyOwnerOption,
  PropertyFormValues,
  PropertyListFilters,
  PropertyMediaInput,
  SavedProperty,
} from '../types/property'
import type {
  PropertiesResponse,
  PropertyResponse,
  PropertySaveResponse,
  UploadPropertyMediaResponse,
} from '../types/service'
import {
  mapProperty,
  toApiPurpose,
  toSavedProperty,
  toCreatePayload,
  toUpdatePayload,
} from '../utils/property-adapter'

export class PropertiesService extends BaseService {
  private readonly path = '/properties'

  listPage(filters: PropertyListFilters = {}): Promise<PropertyPage> {
    const params = {
      ...(filters.locale ? { locale: filters.locale } : {}),
      page: filters.page ?? 1,
      pageSize: filters.pageSize ?? 25,
      ...(filters.sortBy ? { sortBy: filters.sortBy } : {}),
      ...(filters.sortOrder ? { sortOrder: filters.sortOrder } : {}),
      ...(filters.search ? { search: filters.search } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.purpose ? { purpose: toApiPurpose(filters.purpose) } : {}),
    }
    return this.http
      .get<PropertiesResponse>(this.path, { params })
      .then((response) => ({ ...response, properties: response.properties.map(mapProperty) }))
  }

  listOwners(): Promise<PropertyOwnerOption[]> {
    return fetchAllPages((page) =>
      this.http
        .get<PropertyOwnersResponse>(`${this.path}/owners`, { params: { page, pageSize: 100 } })
        .then((result) => ({ items: result.owners, totalPages: result.pagination.totalPages })),
    )
  }

  getById(id: string): Promise<Property> {
    return this.http
      .get<PropertyResponse>(`${this.path}/${id}`)
      .then((data) => mapProperty(data.property))
  }

  listBrokers(): Promise<PropertyBrokerOption[]> {
    return fetchAllPages((page) =>
      this.http
        .get<PropertyBrokersResponse>(`${this.path}/brokers`, { params: { page, pageSize: 100 } })
        .then((result) => ({ items: result.brokers, totalPages: result.pagination.totalPages })),
    )
  }

  create(payload: PropertyFormValues): Promise<SavedProperty> {
    return this.http
      .post<PropertySaveResponse>(this.path, toCreatePayload(payload))
      .then(toSavedProperty)
  }

  update(id: string, payload: Partial<PropertyFormValues>): Promise<SavedProperty> {
    return this.http
      .patch<PropertySaveResponse>(`${this.path}/${id}`, toUpdatePayload(payload))
      .then(toSavedProperty)
  }

  publish(id: string): Promise<Property> {
    return this.http
      .post<PropertyResponse>(`${this.path}/${id}/publish`)
      .then((data) => mapProperty(data.property))
  }

  unpublish(id: string): Promise<Property> {
    return this.http
      .post<PropertyResponse>(`${this.path}/${id}/unpublish`)
      .then((data) => mapProperty(data.property))
  }

  remove(id: string): Promise<void> {
    return this.http.delete<void>(`${this.path}/${id}`)
  }

  uploadMedia(file: File): Promise<PropertyMediaInput> {
    const formData = new FormData()
    formData.append('file', file)

    return this.http
      .post<UploadPropertyMediaResponse>(`${this.path}/media`, formData, {
        headers: { 'Content-Type': undefined },
      })
      .then((data) => ({ url: data.media.url, type: 'photo' }))
  }
}

export const propertiesService = new PropertiesService()
