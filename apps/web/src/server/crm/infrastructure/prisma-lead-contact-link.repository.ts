import type { LeadContactLinkPort } from '../application/ports/lead-contact-link.port'
import { ContactNotFoundError, LeadContactConflictError, LeadNotFoundError } from '../domain/errors'
import type { CrmDatabase, CrmScope } from '../types/prisma'
import { contactAccess } from './contact-access'
import { crmRecordAccess } from './crm-record-access'
import { recordLeadEvent } from './record-lead-event'
import { recordCrmAudit } from './record-crm-audit'

export class PrismaLeadContactLinkRepository implements LeadContactLinkPort {
  constructor(
    private readonly db: CrmDatabase,
    private readonly scope: CrmScope,
  ) {}
  async link(leadId: string, contactId: string): Promise<void> {
    const lead = await this.db.lead.findFirst({
      where: {
        id: leadId,
        tenantId: this.scope.actorTenantId,
        ...crmRecordAccess(this.scope),
      },
      include: { opportunity: { select: { id: true, contactId: true } } },
    })
    const contact = await this.db.contact.findFirst({
      where: { ...contactAccess(this.scope), id: contactId, archivedAt: null },
    })
    if (!lead) throw new LeadNotFoundError()
    if (!contact) throw new ContactNotFoundError()
    if (
      (lead.contactId && lead.contactId !== contact.id) ||
      (lead.opportunity?.contactId && lead.opportunity.contactId !== contact.id)
    )
      throw new LeadContactConflictError()
    // Only the request that still finds the lead without another contact wins the link.
    const updated = await this.db.lead.updateMany({
      where: {
        id: lead.id,
        tenantId: this.scope.actorTenantId,
        OR: [{ contactId: null }, { contactId: contact.id }],
      },
      data: {
        contactId: contact.id,
        name: contact.name,
        email: contact.email,
        phone: contact.phone || lead.phone,
        updatedById: this.scope.actorId,
      },
    })
    if (updated.count === 0) throw new LeadContactConflictError()
    if (lead.opportunity && !lead.opportunity.contactId) {
      const linkedOpportunity = await this.db.opportunity.updateMany({
        where: { id: lead.opportunity.id, tenantId: this.scope.actorTenantId, contactId: null },
        data: {
          contactId: contact.id,
          interestedName: contact.name,
          interestedEmail: contact.email,
          interestedPhone: contact.phone,
          updatedById: this.scope.actorId,
        },
      })
      if (linkedOpportunity.count === 0) throw new LeadContactConflictError()
      await recordCrmAudit(this.db, this.scope, 'OPPORTUNITY', lead.opportunity.id, 'UPDATED', [
        'contactId',
      ])
    }
    if (lead.lastContactAt)
      await this.db.contact.updateMany({
        where: {
          id: contact.id,
          tenantId: this.scope.actorTenantId,
          OR: [{ lastInteraction: null }, { lastInteraction: { lt: lead.lastContactAt } }],
        },
        data: { lastInteraction: lead.lastContactAt, updatedById: this.scope.actorId },
      })
    await recordLeadEvent(this.db, this.scope, lead.id, 'CONTACT_LINKED')
    await recordCrmAudit(this.db, this.scope, 'LEAD', lead.id, 'UPDATED', ['contactId'])
    await recordCrmAudit(this.db, this.scope, 'CONTACT', contact.id, 'UPDATED', ['leads'])
  }
}
