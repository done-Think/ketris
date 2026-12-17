import type {
  FindContactByEmailInput,
  FindContactByEmailOutput,
} from '../../types/find-contact-by-email.use-case.types'
import { assertAgentOwnsContact, assertCrmAccess } from '../authorization'
import type { ContactRepository } from '../ports/contact-repository.port'
import type { OpportunityRepository } from '../ports/opportunity-repository.port'

export class FindContactByEmailUseCase {
  constructor(
    private readonly contactRepository: ContactRepository,
    private readonly opportunityRepository: OpportunityRepository,
  ) {}

  async execute(input: FindContactByEmailInput): Promise<FindContactByEmailOutput> {
    assertCrmAccess(input.actorRole)
    const contact = await this.contactRepository.findByEmail(input.actorTenantId, input.email)
    if (!contact || contact.archivedAt) return null

    await assertAgentOwnsContact(
      this.opportunityRepository,
      input.actorTenantId,
      contact.id,
      input.actorId,
      input.actorRole,
      contact.createdById,
      await this.contactRepository.hasLeadForAgent(input.actorTenantId, contact.id, input.actorId),
    )

    return contact
  }
}
