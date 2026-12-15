import { BaseService } from '@shared/lib/api/base-service'
import type {
  InstagramConnectionState,
  InstagramPublicationInput,
  InstagramPublicationList,
  InstagramPublicationState,
} from '../types/instagram'

class InstagramService extends BaseService {
  connection() {
    return this.http.get<InstagramConnectionState>('/instagram/connection')
  }
  connect() {
    return this.http.post<{ authorizationUrl: string }>('/instagram/oauth/start')
  }
  disconnect() {
    return this.http.delete('/instagram/connection')
  }
  publications(propertyId: string) {
    return this.http.get<InstagramPublicationList>(
      `/instagram/properties/${encodeURIComponent(propertyId)}/publications`,
    )
  }
  queue(propertyId: string, input: InstagramPublicationInput) {
    return this.http.post<{ publication: InstagramPublicationState }>(
      `/instagram/properties/${encodeURIComponent(propertyId)}/publications`,
      input,
    )
  }
  retry(id: string, requestId: string) {
    return this.http.post(`/instagram/publications/${encodeURIComponent(id)}/retry`, { requestId })
  }
}
export const instagramService = new InstagramService()
