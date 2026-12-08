import type { InstagramActor } from '../../types/instagram'
import type { InstagramRepository } from '../ports/instagram-repository.port'
import type { CheckInstagramPublicationUseCase } from './check-instagram-publication.use-case'
import type { ListInstagramPublicationsUseCase } from './list-instagram-publications.use-case'

export class CheckPropertyInstagramPublicationsUseCase {
  constructor(
    private readonly repository: InstagramRepository,
    private readonly list: ListInstagramPublicationsUseCase,
    private readonly check: CheckInstagramPublicationUseCase,
  ) {}

  async execute(actor: InstagramActor, propertyId: string) {
    const jobs = await this.list.execute(actor, propertyId)
    const connection = await this.repository.connection(actor.tenantId, actor.id)
    await Promise.all(jobs.map((job) => this.check.execute(job, connection)))
  }
}
