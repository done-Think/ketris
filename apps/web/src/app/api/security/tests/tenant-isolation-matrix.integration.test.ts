import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { POST as cancelEvent } from '../../agenda/events/[id]/cancel/route'
import { POST as eventOutcome } from '../../agenda/events/[id]/outcome/route'
import { POST as rescheduleEvent } from '../../agenda/events/[id]/reschedule/route'
import { GET as getEvent, PATCH as patchEvent } from '../../agenda/events/[id]/route'
import { POST as cancelContract } from '../../contracts/[id]/cancel/route'
import { POST as closeContract } from '../../contracts/[id]/close/route'
import { GET as downloadContractDocument } from '../../contracts/[id]/documents/[documentId]/download/route'
import { POST as addContractDocument } from '../../contracts/[id]/documents/route'
import { POST as initContractDocumentUpload } from '../../contracts/[id]/documents/uploads/route'
import { GET as contractHistory } from '../../contracts/[id]/history/route'
import { POST as linkContractParty } from '../../contracts/[id]/parties/[partyId]/link-user/route'
import { POST as signContractParty } from '../../contracts/[id]/parties/[partyId]/sign/route'
import { POST as adjustContractRent } from '../../contracts/[id]/rent-adjustment/route'
import { GET as getContract, PATCH as patchContract } from '../../contracts/[id]/route'
import {
  DELETE as deleteContact,
  GET as getContact,
  PATCH as patchContact,
} from '../../crm/contacts/[id]/route'
import {
  GET as listContactInteractions,
  POST as addContactInteraction,
} from '../../crm/contacts/[id]/interactions/route'
import { PATCH as patchInteraction } from '../../crm/interactions/[id]/route'
import { POST as contactLead } from '../../crm/leads/[id]/contact/route'
import { POST as convertLead } from '../../crm/leads/[id]/convert/route'
import {
  GET as listLeadInteractions,
  POST as addLeadInteraction,
} from '../../crm/leads/[id]/interactions/route'
import { GET as getLead, PATCH as patchLead } from '../../crm/leads/[id]/route'
import {
  GET as listOpportunityActivities,
  POST as addOpportunityActivity,
} from '../../crm/opportunities/[id]/activities/route'
import { GET as listOpportunityInteractions } from '../../crm/opportunities/[id]/interactions/route'
import { POST as respondOpportunity } from '../../crm/opportunities/[id]/respond/route'
import { PUT as setOpportunityResponsible } from '../../crm/opportunities/[id]/responsible/route'
import {
  DELETE as deleteOpportunity,
  GET as getOpportunity,
  PATCH as patchOpportunity,
} from '../../crm/opportunities/[id]/route'
import { GET as getCrmProperty } from '../../crm/properties/[id]/route'
import { POST as cancelCharge } from '../../financial/charges/[id]/cancel/route'
import { GET as chargeHistory } from '../../financial/charges/[id]/history/route'
import { POST as reverseChargePayment } from '../../financial/charges/[id]/payment-reversal/route'
import { POST as registerChargePayment } from '../../financial/charges/[id]/payment/route'
import { GET as downloadChargeReceipt } from '../../financial/charges/[id]/receipts/[receiptId]/download/route'
import { POST as initChargeReceiptUpload } from '../../financial/charges/[id]/receipt-uploads/route'
import {
  DELETE as deleteCharge,
  GET as getCharge,
  PATCH as patchCharge,
} from '../../financial/charges/[id]/route'
import { GET as getMaintenanceMedia } from '../../maintenance/media/[...key]/route'
import { PATCH as patchProvider } from '../../maintenance/providers/[id]/route'
import { POST as ticketAction } from '../../maintenance/tickets/[id]/actions/route'
import { GET as ticketActivities } from '../../maintenance/tickets/[id]/activities/route'
import { POST as completeTicketAttachment } from '../../maintenance/tickets/[id]/attachments/complete/route'
import { POST as addTicketAttachment } from '../../maintenance/tickets/[id]/attachments/route'
import { POST as initTicketAttachmentUpload } from '../../maintenance/tickets/[id]/attachments/upload/route'
import { POST as addTicketNote } from '../../maintenance/tickets/[id]/notes/route'
import { POST as resolveTicket } from '../../maintenance/tickets/[id]/resolve/route'
import {
  DELETE as deleteTicket,
  GET as getTicket,
  PATCH as patchTicket,
} from '../../maintenance/tickets/[id]/route'
import { GET as propertyHistoryEvent } from '../../properties/[id]/history/[eventId]/route'
import { GET as propertyHistory } from '../../properties/[id]/history/route'
import { POST as publishProperty } from '../../properties/[id]/publish/route'
import {
  DELETE as deleteProperty,
  GET as getProperty,
  PATCH as patchProperty,
} from '../../properties/[id]/route'
import { POST as unpublishProperty } from '../../properties/[id]/unpublish/route'
import { DELETE as cancelInvitation } from '../../team/invitations/[id]/route'
import { POST as resendInvitation } from '../../team/invitations/[id]/resend/route'
import { POST as activateMember } from '../../team/members/[id]/activate/route'
import { POST as deactivateMember } from '../../team/members/[id]/deactivate/route'
import { GET as getMemberGoal, PUT as putMemberGoal } from '../../team/members/[id]/goal/route'
import { POST as shareMember } from '../../team/members/[id]/share/route'
import { POST as transferMember } from '../../team/members/[id]/transfer/route'
import {
  createTenantIsolationFixture,
  type TenantIsolationFixture,
} from './tenant-isolation-matrix.fixtures'

type Handler = (request: NextRequest, context: never) => Promise<Response>
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
type Ids = TenantIsolationFixture['ids']

interface Case {
  /** What the row-level check watches: the resource row must be identical afterwards. */
  resource: keyof Ids
  name: string
  method: Method
  /** URL after `/api/`. */
  path: (ids: Ids) => string
  handler: Handler
  params: (ids: Ids) => Record<string, string | string[]>
  body?: (ids: Ids) => unknown
  /** Default 404. A signed upload token cannot be minted across tenants, so its confirmation is rejected as 400 before any lookup. */
  expected?: number
  multipart?: boolean
}

const rows: Record<keyof Ids, (id: string) => Promise<unknown>> = {
  contract: (id) => prisma.contract.findUnique({ where: { id } }),
  contractParty: (id) => prisma.contractParty.findUnique({ where: { id } }),
  contractDocument: (id) => prisma.contractDocument.findUnique({ where: { id } }),
  charge: (id) => prisma.charge.findUnique({ where: { id } }),
  chargeReceipt: (id) => prisma.chargeReceipt.findUnique({ where: { id } }),
  ticket: (id) => prisma.maintenanceTicket.findUnique({ where: { id } }),
  ticketAttachment: (id) => prisma.maintenanceTicketAttachment.findUnique({ where: { id } }),
  provider: (id) => prisma.maintenanceProvider.findUnique({ where: { id } }),
  property: (id) => prisma.property.findUnique({ where: { id } }),
  propertyEvent: (id) => prisma.propertyAuditEvent.findUnique({ where: { id } }),
  lead: (id) => prisma.lead.findUnique({ where: { id } }),
  contact: (id) => prisma.contact.findUnique({ where: { id } }),
  opportunity: (id) => prisma.opportunity.findUnique({ where: { id } }),
  interaction: (id) => prisma.crmInteraction.findUnique({ where: { id } }),
  event: (id) => prisma.agendaEvent.findUnique({ where: { id } }),
  member: (id) => prisma.user.findUnique({ where: { id } }),
  invitation: (id) => prisma.teamInvitation.findUnique({ where: { id } }),
}

const byId = (key: keyof Ids) => (ids: Ids) => ({ id: ids[key] })
const SHA = 'a'.repeat(64)
const PORTFOLIO = { properties: true, leads: true, opportunities: true, futureEvents: true }
const party = (name: string, cpf: string) => ({
  name,
  cpf,
  email: `${cpf}@example.com`,
  phone: '41999990000',
})
function contractEditBody() {
  return {
    amount: 2750,
    type: 'RESIDENTIAL',
    dueDay: 7,
    startDate: '2026-01-01',
    endDate: '2027-01-01',
    adjustmentIndex: 'IGPM',
    guaranteeType: 'DEPOSIT',
    owner: party('Proprietário', '52998224725'),
    tenant: party('Locatário', '11144477735'),
  }
}

// The bodies are valid for each route's schema, so a 400 never hides a tenant leak.
const matrix: Case[] = [
  // contrato
  c('contract', 'GET contrato', 'GET', (i) => `contracts/${i.contract}`, getContract),
  c('contract', 'PATCH contrato', 'PATCH', (i) => `contracts/${i.contract}`, patchContract, {
    body: () => contractEditBody(),
  }),
  c(
    'contract',
    'GET histórico do contrato',
    'GET',
    (i) => `contracts/${i.contract}/history`,
    contractHistory,
  ),
  c(
    'contract',
    'POST cancelar contrato',
    'POST',
    (i) => `contracts/${i.contract}/cancel`,
    cancelContract,
    {
      body: () => ({ reason: 'Teste de isolamento' }),
    },
  ),
  c(
    'contract',
    'POST encerrar contrato',
    'POST',
    (i) => `contracts/${i.contract}/close`,
    closeContract,
    {
      body: () => ({ reason: 'Teste de isolamento' }),
    },
  ),
  c(
    'contract',
    'POST reajuste do contrato',
    'POST',
    (i) => `contracts/${i.contract}/rent-adjustment`,
    adjustContractRent,
    {
      body: () => ({ amount: 2750, effectiveFrom: '2026-12-01' }),
    },
  ),
  c(
    'contractDocument',
    'POST anexar documento ao contrato',
    'POST',
    (i) => `contracts/${i.contract}/documents`,
    addContractDocument,
    {
      body: () => ({ uploadToken: 'x'.repeat(40) }),
      expected: 400,
    },
  ),
  c(
    'contractDocument',
    'POST ticket de upload do contrato',
    'POST',
    (i) => `contracts/${i.contract}/documents/uploads`,
    initContractDocumentUpload,
    {
      body: () => ({ name: 'a.pdf', size: 100, sha256: SHA }),
    },
  ),
  {
    resource: 'contractDocument',
    name: 'GET download do documento do contrato',
    method: 'GET',
    path: (i) => `contracts/${i.contract}/documents/${i.contractDocument}/download`,
    handler: downloadContractDocument as Handler,
    params: (i) => ({ id: i.contract, documentId: i.contractDocument }),
  },
  {
    resource: 'contractParty',
    name: 'POST vincular usuário à parte do contrato',
    method: 'POST',
    path: (i) => `contracts/${i.contract}/parties/${i.contractParty}/link-user`,
    handler: linkContractParty as Handler,
    params: (i) => ({ id: i.contract, partyId: i.contractParty }),
    body: () => ({ email: 'alguem@example.com' }),
  },
  {
    resource: 'contractParty',
    name: 'POST assinar pela parte do contrato',
    method: 'POST',
    path: (i) => `contracts/${i.contract}/parties/${i.contractParty}/sign`,
    handler: signContractParty as Handler,
    params: (i) => ({ id: i.contract, partyId: i.contractParty }),
    body: () => ({ documentId: 'doc-x' }),
  },
  // cobrança
  c('charge', 'GET cobrança', 'GET', (i) => `financial/charges/${i.charge}`, getCharge),
  c('charge', 'PATCH cobrança', 'PATCH', (i) => `financial/charges/${i.charge}`, patchCharge, {
    body: () => ({ description: 'Alterada pelo tenant A' }),
  }),
  c('charge', 'DELETE cobrança', 'DELETE', (i) => `financial/charges/${i.charge}`, deleteCharge),
  c(
    'charge',
    'GET histórico da cobrança',
    'GET',
    (i) => `financial/charges/${i.charge}/history`,
    chargeHistory,
  ),
  c(
    'charge',
    'POST cancelar cobrança',
    'POST',
    (i) => `financial/charges/${i.charge}/cancel`,
    cancelCharge,
    {
      body: () => ({ reason: 'Teste de isolamento' }),
    },
  ),
  c(
    'charge',
    'POST pagamento da cobrança',
    'POST',
    (i) => `financial/charges/${i.charge}/payment`,
    registerChargePayment,
    {
      body: () => ({ paidAt: '2026-11-05', paymentMethod: 'PIX' }),
    },
  ),
  c(
    'charge',
    'POST estorno do pagamento',
    'POST',
    (i) => `financial/charges/${i.charge}/payment-reversal`,
    reverseChargePayment,
    {
      body: () => ({ reason: 'Teste de isolamento' }),
    },
  ),
  c(
    'charge',
    'POST ticket de upload do comprovante',
    'POST',
    (i) => `financial/charges/${i.charge}/receipt-uploads`,
    initChargeReceiptUpload,
    {
      body: () => ({ name: 'r.pdf', contentType: 'application/pdf', size: 100, sha256: SHA }),
    },
  ),
  {
    resource: 'chargeReceipt',
    name: 'GET download do comprovante da cobrança',
    method: 'GET',
    path: (i) => `financial/charges/${i.charge}/receipts/${i.chargeReceipt}/download`,
    handler: downloadChargeReceipt as Handler,
    params: (i) => ({ id: i.charge, receiptId: i.chargeReceipt }),
  },
  // chamado
  c('ticket', 'GET chamado', 'GET', (i) => `maintenance/tickets/${i.ticket}`, getTicket),
  c('ticket', 'PATCH chamado', 'PATCH', (i) => `maintenance/tickets/${i.ticket}`, patchTicket, {
    body: () => ({ title: 'Alterado pelo tenant A' }),
  }),
  c('ticket', 'DELETE chamado', 'DELETE', (i) => `maintenance/tickets/${i.ticket}`, deleteTicket),
  c(
    'ticket',
    'GET atividades do chamado',
    'GET',
    (i) => `maintenance/tickets/${i.ticket}/activities`,
    ticketActivities,
  ),
  c(
    'ticket',
    'POST ação do chamado',
    'POST',
    (i) => `maintenance/tickets/${i.ticket}/actions`,
    ticketAction,
    {
      body: () => ({ action: 'start' }),
    },
  ),
  c(
    'ticket',
    'POST nota do chamado',
    'POST',
    (i) => `maintenance/tickets/${i.ticket}/notes`,
    addTicketNote,
    {
      body: () => ({ message: 'Nota do tenant A' }),
    },
  ),
  c(
    'ticket',
    'POST resolver chamado',
    'POST',
    (i) => `maintenance/tickets/${i.ticket}/resolve`,
    resolveTicket,
    {
      body: () => ({}),
    },
  ),
  c(
    'ticketAttachment',
    'POST ticket de upload do anexo do chamado',
    'POST',
    (i) => `maintenance/tickets/${i.ticket}/attachments/upload`,
    initTicketAttachmentUpload,
    {
      body: () => ({ filename: 'a.png', contentType: 'image/png', size: 100, sha256: SHA }),
    },
  ),
  c(
    'ticketAttachment',
    'POST concluir upload do anexo do chamado',
    'POST',
    (i) => `maintenance/tickets/${i.ticket}/attachments/complete`,
    completeTicketAttachment,
    {
      body: () => ({ token: 'x'.repeat(40) }),
    },
  ),
  {
    resource: 'ticketAttachment',
    name: 'POST anexar arquivo ao chamado',
    method: 'POST',
    path: (i) => `maintenance/tickets/${i.ticket}/attachments`,
    handler: addTicketAttachment as Handler,
    params: byId('ticket'),
    multipart: true,
  },
  c(
    'provider',
    'PATCH prestador',
    'PATCH',
    (i) => `maintenance/providers/${i.provider}`,
    patchProvider,
    {
      body: () => ({ name: 'Alterado pelo tenant A' }),
      params: byId('provider'),
    },
  ),
  // imóvel
  c('property', 'GET imóvel', 'GET', (i) => `properties/${i.property}`, getProperty),
  c('property', 'PATCH imóvel', 'PATCH', (i) => `properties/${i.property}`, patchProperty, {
    body: () => ({ title: 'Alterado pelo tenant A' }),
  }),
  c('property', 'DELETE imóvel', 'DELETE', (i) => `properties/${i.property}`, deleteProperty),
  c(
    'property',
    'POST publicar imóvel',
    'POST',
    (i) => `properties/${i.property}/publish`,
    publishProperty,
  ),
  c(
    'property',
    'POST despublicar imóvel',
    'POST',
    (i) => `properties/${i.property}/unpublish`,
    unpublishProperty,
  ),
  c(
    'property',
    'GET histórico do imóvel',
    'GET',
    (i) => `properties/${i.property}/history`,
    propertyHistory,
  ),
  {
    resource: 'propertyEvent',
    name: 'GET evento do histórico do imóvel',
    method: 'GET',
    path: (i) => `properties/${i.property}/history/${i.propertyEvent}`,
    handler: propertyHistoryEvent as Handler,
    params: (i) => ({ id: i.property, eventId: i.propertyEvent }),
  },
  // lead
  c('lead', 'GET lead', 'GET', (i) => `crm/leads/${i.lead}`, getLead),
  c('lead', 'PATCH lead', 'PATCH', (i) => `crm/leads/${i.lead}`, patchLead, {
    body: () => ({ notes: 'Alterada pelo tenant A' }),
  }),
  c('lead', 'POST contato com o lead', 'POST', (i) => `crm/leads/${i.lead}/contact`, contactLead, {
    body: () => ({ contactId: 'contact-x' }),
  }),
  c('lead', 'POST converter lead', 'POST', (i) => `crm/leads/${i.lead}/convert`, convertLead, {
    body: () => ({ propertyId: 'property-x', proposedValue: 1000 }),
  }),
  c(
    'lead',
    'GET interações do lead',
    'GET',
    (i) => `crm/leads/${i.lead}/interactions`,
    listLeadInteractions,
  ),
  c(
    'lead',
    'POST interação do lead',
    'POST',
    (i) => `crm/leads/${i.lead}/interactions`,
    addLeadInteraction,
    {
      body: () => ({ requestId: crypto.randomUUID(), channel: 'PHONE' }),
    },
  ),
  c(
    'interaction',
    'PATCH interação',
    'PATCH',
    (i) => `crm/interactions/${i.interaction}`,
    patchInteraction,
    {
      body: () => ({ status: 'CONTACT_MADE' }),
    },
  ),
  // contato
  c('contact', 'GET contato', 'GET', (i) => `crm/contacts/${i.contact}`, getContact),
  c('contact', 'PATCH contato', 'PATCH', (i) => `crm/contacts/${i.contact}`, patchContact, {
    body: () => ({ name: 'Alterado pelo tenant A' }),
  }),
  c('contact', 'DELETE contato', 'DELETE', (i) => `crm/contacts/${i.contact}`, deleteContact),
  c(
    'contact',
    'GET interações do contato',
    'GET',
    (i) => `crm/contacts/${i.contact}/interactions`,
    listContactInteractions,
  ),
  c(
    'contact',
    'POST interação do contato',
    'POST',
    (i) => `crm/contacts/${i.contact}/interactions`,
    addContactInteraction,
    {
      body: () => ({ requestId: crypto.randomUUID(), channel: 'PHONE' }),
    },
  ),
  // oportunidade
  c(
    'opportunity',
    'GET oportunidade',
    'GET',
    (i) => `crm/opportunities/${i.opportunity}`,
    getOpportunity,
  ),
  c(
    'opportunity',
    'PATCH oportunidade',
    'PATCH',
    (i) => `crm/opportunities/${i.opportunity}`,
    patchOpportunity,
    {
      body: () => ({ notes: 'Alterada pelo tenant A' }),
    },
  ),
  c(
    'opportunity',
    'DELETE oportunidade',
    'DELETE',
    (i) => `crm/opportunities/${i.opportunity}`,
    deleteOpportunity,
  ),
  c(
    'opportunity',
    'GET atividades da oportunidade',
    'GET',
    (i) => `crm/opportunities/${i.opportunity}/activities`,
    listOpportunityActivities,
  ),
  c(
    'opportunity',
    'POST atividade da oportunidade',
    'POST',
    (i) => `crm/opportunities/${i.opportunity}/activities`,
    addOpportunityActivity,
    {
      body: () => ({ type: 'NOTE', description: 'Nota do tenant A' }),
    },
  ),
  c(
    'opportunity',
    'GET interações da oportunidade',
    'GET',
    (i) => `crm/opportunities/${i.opportunity}/interactions`,
    listOpportunityInteractions,
  ),
  c(
    'opportunity',
    'POST responder oportunidade',
    'POST',
    (i) => `crm/opportunities/${i.opportunity}/respond`,
    respondOpportunity,
    {
      body: () => ({ action: 'REJECT' }),
    },
  ),
  c(
    'opportunity',
    'PUT responsável da oportunidade',
    'PUT',
    (i) => `crm/opportunities/${i.opportunity}/responsible`,
    setOpportunityResponsible,
    {
      body: () => ({ responsibleId: 'user-x' }),
    },
  ),
  c(
    'property',
    'GET imóvel pelo CRM',
    'GET',
    (i) => `crm/properties/${i.property}`,
    getCrmProperty,
  ),
  // evento
  c('event', 'GET evento', 'GET', (i) => `agenda/events/${i.event}`, getEvent),
  c('event', 'PATCH evento', 'PATCH', (i) => `agenda/events/${i.event}`, patchEvent, {
    body: () => ({ title: 'Alterado pelo tenant A' }),
  }),
  c(
    'event',
    'POST cancelar evento',
    'POST',
    (i) => `agenda/events/${i.event}/cancel`,
    cancelEvent,
    {
      body: () => ({ reason: 'Teste de isolamento' }),
    },
  ),
  c(
    'event',
    'POST resultado do evento',
    'POST',
    (i) => `agenda/events/${i.event}/outcome`,
    eventOutcome,
    {
      body: () => ({ outcome: 'COMPLETED' }),
    },
  ),
  c(
    'event',
    'POST reagendar evento',
    'POST',
    (i) => `agenda/events/${i.event}/reschedule`,
    rescheduleEvent,
    {
      body: () => ({ start: '2027-03-11T13:00:00.000Z', durationMinutes: 60 }),
    },
  ),
  // membro
  c(
    'member',
    'POST ativar membro',
    'POST',
    (i) => `team/members/${i.member}/activate`,
    activateMember,
  ),
  c(
    'member',
    'POST desativar membro',
    'POST',
    (i) => `team/members/${i.member}/deactivate`,
    deactivateMember,
    {
      body: () => ({ destinationId: 'user-x' }),
    },
  ),
  c('member', 'GET meta do membro', 'GET', (i) => `team/members/${i.member}/goal`, getMemberGoal),
  c('member', 'PUT meta do membro', 'PUT', (i) => `team/members/${i.member}/goal`, putMemberGoal, {
    body: () => ({ monthlySales: 5 }),
  }),
  c(
    'member',
    'POST compartilhar carteira do membro',
    'POST',
    (i) => `team/members/${i.member}/share`,
    shareMember,
    {
      body: () => ({ ...PORTFOLIO, destinationIds: ['user-x'], revoke: false }),
    },
  ),
  c(
    'member',
    'POST transferir carteira do membro',
    'POST',
    (i) => `team/members/${i.member}/transfer`,
    transferMember,
    {
      body: () => ({ ...PORTFOLIO, destinationId: 'user-x' }),
    },
  ),
  c(
    'invitation',
    'DELETE convite',
    'DELETE',
    (i) => `team/invitations/${i.invitation}`,
    cancelInvitation,
  ),
  c(
    'invitation',
    'POST reenviar convite',
    'POST',
    (i) => `team/invitations/${i.invitation}/resend`,
    resendInvitation,
    {
      body: () => ({ locale: 'pt-BR' }),
    },
  ),
]

function c(
  resource: keyof Ids,
  name: string,
  method: Method,
  path: Case['path'],
  handler: unknown,
  options: {
    body?: Case['body']
    params?: Case['params']
    expected?: number
    multipart?: boolean
  } = {},
): Case {
  const idKey: keyof Ids = path === undefined ? resource : idKeyOf(path)
  return {
    resource,
    name,
    method,
    path,
    handler: handler as Handler,
    params: options.params ?? ((ids) => ({ id: ids[idKey] })),
    ...(options.body ? { body: options.body } : {}),
    ...(options.expected ? { expected: options.expected } : {}),
    ...(options.multipart ? { multipart: true } : {}),
  }
}

/** The `[id]` in these routes is the first id in the URL; read it back from a probe path. */
function idKeyOf(path: Case['path']): keyof Ids {
  const probe = Object.fromEntries(
    (Object.keys(rows) as Array<keyof Ids>).map((key) => [key, `__${key}__`]),
  ) as Ids
  const first = /__(\w+?)__/.exec(path(probe))
  return (first?.[1] ?? 'contract') as keyof Ids
}

describe('matriz de isolamento entre tenants', () => {
  let fixture: TenantIsolationFixture

  beforeAll(async () => {
    fixture = await createTenantIsolationFixture()
  })

  afterAll(async () => {
    await fixture?.cleanup()
    await prisma.$disconnect()
  })

  async function request(
    path: string,
    method: Method,
    body?: unknown,
    multipart = false,
  ): Promise<NextRequest> {
    const authorization = `Bearer ${fixture.tokenA}`
    if (multipart) {
      const form = new FormData()
      form.set(
        'file',
        new File([new Uint8Array([137, 80, 78, 71])], 'a.png', { type: 'image/png' }),
      )
      const probe = new Request(`http://localhost/api/${path}`, { method, body: form })
      const payload = await probe.arrayBuffer()
      return new NextRequest(`http://localhost/api/${path}`, {
        method,
        body: payload,
        headers: {
          authorization,
          'content-type': probe.headers.get('content-type') ?? '',
          'content-length': String(payload.byteLength),
        },
      })
    }
    return new NextRequest(`http://localhost/api/${path}`, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      headers: { 'Content-Type': 'application/json', authorization },
    })
  }

  it.each(matrix.map((entry) => [entry.name, entry] as const))(
    'tenant A não alcança o recurso do tenant B: %s',
    async (_name, entry) => {
      const ids = fixture.ids
      const before = await rows[entry.resource](ids[entry.resource])

      const response = await entry.handler(
        await request(entry.path(ids), entry.method, entry.body?.(ids), entry.multipart),
        { params: Promise.resolve(entry.params(ids)) } as never,
      )

      expect(response.status, await safeText(response)).toBe(entry.expected ?? 404)
      expect(await rows[entry.resource](ids[entry.resource])).toEqual(before)
    },
  )

  it.each([
    ['contrato', 'contracts', 'contract', getContract],
    ['cobrança', 'financial/charges', 'charge', getCharge],
    ['chamado', 'maintenance/tickets', 'ticket', getTicket],
    ['imóvel', 'properties', 'property', getProperty],
    ['lead', 'crm/leads', 'lead', getLead],
    ['evento', 'agenda/events', 'event', getEvent],
  ] as const)(
    'controle: o dono do tenant B alcança o próprio %s, então o 404 vem do isolamento',
    async (_name, base, key, handler) => {
      const id = fixture.ids[key]
      const response = await (handler as Handler)(
        new NextRequest(`http://localhost/api/${base}/${id}`, {
          headers: { authorization: `Bearer ${fixture.tokenB}` },
        }),
        { params: Promise.resolve({ id }) } as never,
      )

      expect(response.status, await safeText(response)).toBe(200)
    },
  )

  it('tenant A não baixa o anexo do chamado do tenant B pela URL de mídia', async () => {
    const before = await rows.ticketAttachment(fixture.ids.ticketAttachment)
    const response = await getMaintenanceMedia(
      await request(`maintenance/media/${fixture.attachmentKey.join('/')}`, 'GET'),
      { params: Promise.resolve({ key: fixture.attachmentKey }) } as never,
    )

    expect(response.status, await safeText(response)).toBe(404)
    expect(await rows.ticketAttachment(fixture.ids.ticketAttachment)).toEqual(before)
  })
})

async function safeText(response: Response): Promise<string> {
  try {
    return await response.clone().text()
  } catch {
    return ''
  }
}
