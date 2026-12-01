import type { InstagramRepository } from '../ports/instagram-repository.port'
import type { InstagramActor } from '../../types/instagram'
import { assertInstagramActor, assertInstagramProperty } from '../../domain/access'
import type { CheckInstagramPublicationUseCase } from './check-instagram-publication.use-case'

export class ListInstagramPublicationsUseCase {
  constructor(
    private readonly repository: InstagramRepository,
    private readonly check: CheckInstagramPublicationUseCase,
  ) {}

  async execute(actor: InstagramActor, propertyId: string) {
    assertInstagramActor(actor)
    const property = await this.repository.property(actor.tenantId, propertyId)
    assertInstagramProperty(actor, property)
    const jobs = await this.repository.publications(actor.tenantId, propertyId, actor.id)
    const connection = await this.repository.connection(actor.tenantId, actor.id)
    await Promise.all(jobs.map((job) => this.check.execute(job, connection)))
    return this.repository.publications(actor.tenantId, propertyId, actor.id)
  }
}
