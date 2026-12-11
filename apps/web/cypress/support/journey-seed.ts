import { API_CONTRACT_HEADER, API_CONTRACT_VERSION } from '../../src/shared/config/api-contract'
import type { TeamInvitationEmail } from '../types/team-fixtures'
import { randomCpf, saoPauloDate } from './journey-data'
import { api, apiLogin, journeyPassword, registerAgency, type RegisteredAgency } from './journey-ui'

// Builds, through the real API, an agency with an active lease: broker and property owner
// accounts, a published property, the accepted proposal, the signed contract and its rent charge.
// The renter has no account yet (they sign up on their own). Screen specs start from this state instead of repeating the whole journey.

export type ActiveLease = {
  run: string
  agency: RegisteredAgency
  broker: { userId: string; email: string }
  owner: { userId: string; email: string; contactId: string; name: string }
  renter: { email: string; name: string; cpf: string }
  propertyId: string
  propertyTitle: string
  opportunityId: string
  // Empty when the seed stops before that step (see `stage`).
  contractId: string
  chargeId: string
}

// How far the lease goes: the accepted proposal, the contract waiting for signatures, or the
// signed contract with its first rent charge.
export type LeaseStage = 'accepted' | 'draft' | 'active'

export const leaseMonths = 30

export function pdfBytes(label: string) {
  return new TextEncoder().encode(`%PDF-1.7\n% ${label} ${Date.now()}\n%%EOF\n`)
}

export async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// Sends the file to the signed URL (local S3 simulator) the way the browser does.
export function signedPut(
  target: { uploadUrl: string; headers?: Record<string, string> },
  bytes: Uint8Array<ArrayBuffer>,
) {
  return cy
    .wrap(
      fetch(target.uploadUrl, { method: 'PUT', headers: target.headers ?? {}, body: bytes }).then(
        (response) => response.status,
      ),
      { log: false },
    )
    .should('eq', 200)
}

export function uploadPropertyPhoto(token: string): Cypress.Chainable<string> {
  return cy.fixture('journey-photo.jpg', 'base64').then((base64: string) => {
    const form = new FormData()
    form.append('file', Cypress.Blob.base64StringToBlob(base64, 'image/jpeg'), 'fachada.jpg')
    return cy
      .wrap(
        fetch(`${Cypress.config('baseUrl')}/api/properties/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            [API_CONTRACT_HEADER]: String(API_CONTRACT_VERSION),
          },
          body: form,
        }).then(async (response) => ({ status: response.status, body: await response.json() })),
        { log: false },
      )
      .then((response) => {
        const { status, body } = response as { status: number; body: { media: { url: string } } }
        expect(status, JSON.stringify(body)).to.eq(201)
        return body.media.url
      })
  })
}

// `landlordEmail` puts another person as the contract's landlord, such as an independent owner
// account that the agency will link to the contract. `extraLeads` send more proposals while the
// property is still on the market (a rented property leaves the marketplace).
// Creates a rental property with a real photo and publishes it on the marketplace.
export function publishProperty(
  token: string,
  people: { title: string; ownerId?: string; ownerContactId?: string; brokerIds?: string[] },
): Cypress.Chainable<string> {
  return uploadPropertyPhoto(token)
    .then((mediaUrl) =>
      api<{ property: { id: string } }>('POST', '/properties', token, {
        ...people,
        description: 'Apartamento de dois quartos criado pela jornada E2E.',
        purpose: 'RENT',
        type: 'APARTMENT',
        bedrooms: 2,
        bathrooms: 1,
        parkingSpots: 1,
        areaSqm: 68,
        price: 3200,
        rentalPrice: 3200,
        condoFee: 650,
        propertyTax: 120,
        listing: {
          amenities: ['FURNISHED'],
          negotiationTerms: 'Aceita negociação.',
          negotiationConditions: ['RENT_NEGOTIABLE'],
          publishAfterReview: false,
          allowWhatsappContact: true,
          featured: false,
        },
        address: {
          street: 'Rua da Jornada',
          number: '100',
          complement: 'Apto 42',
          neighborhood: 'Pinheiros',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '05422000',
        },
        media: [{ url: mediaUrl, type: 'photo', position: 0 }],
      }),
    )
    .then(({ property }) =>
      api('POST', `/properties/${property.id}/publish`, token).then(() => property.id),
    )
}

export function seedActiveLease(
  run: string,
  label = 'Gestora',
  {
    landlordEmail,
    extraLeads = [],
    stage = 'active',
  }: {
    landlordEmail?: string
    extraLeads?: { name: string; email: string }[]
    stage?: LeaseStage
  } = {},
): Cypress.Chainable<ActiveLease> {
  const mail = (who: string) => `${who}-${run}@journey.example.test`
  const lease = {
    run,
    broker: { email: mail('corretor') },
    owner: { email: mail('proprietaria'), name: `Proprietária ${run}` },
    renter: { email: mail('inquilino'), name: `Inquilino ${run}`, cpf: randomCpf() },
    propertyTitle: `Apartamento Jornada ${run}`,
    contractId: '',
    chargeId: '',
  } as ActiveLease
  const documents = { owner: randomCpf(), renter: lease.renter.cpf, broker: randomCpf() }

  registerAgency(run, label).then((agency) => {
    lease.agency = agency
  })
  cy.then(() =>
    api('POST', '/team/invitations', lease.agency.token, {
      name: `Corretor ${run}`,
      email: lease.broker.email,
      locale: 'pt-BR',
    }),
  )
  cy.then(() =>
    cy.task<TeamInvitationEmail>('readTeamInvitationEmail', lease.broker.email, { log: false }),
  ).then(({ invitationUrl }) =>
    api('POST', '/team/invitations/accept', undefined, {
      token: new URL(invitationUrl).searchParams.get('token'),
      password: journeyPassword,
      document: documents.broker,
    }),
  )
  cy.then(() => apiLogin(lease.broker.email)).then(({ user }) => {
    lease.broker.userId = user.id
  })
  // The renter has no account yet: they sign up on their own and the agency links them later.
  cy.then(() =>
    api<{ user: { id: string } }>('POST', '/auth/users', lease.agency.token, {
      name: lease.owner.name,
      email: lease.owner.email,
      password: journeyPassword,
      role: 'PROPERTY_OWNER',
    }),
  ).then(({ user }) => {
    lease.owner.userId = user.id
  })
  cy.then(() =>
    api<{ contact: { id: string } }>('POST', '/crm/contacts', lease.agency.token, {
      name: lease.owner.name,
      email: lease.owner.email,
      phone: '11977776666',
      type: 'OWNER',
    }),
  ).then(({ contact }) => {
    lease.owner.contactId = contact.id
  })

  cy.then(() =>
    publishProperty(lease.agency.token, {
      title: lease.propertyTitle,
      ownerId: lease.owner.userId,
      ownerContactId: lease.owner.contactId,
      brokerIds: [lease.broker.userId],
    }),
  ).then((propertyId) => {
    lease.propertyId = propertyId
  })

  cy.then(() =>
    api('POST', `/marketplace/properties/${lease.propertyId}/inquiries`, undefined, {
      leadName: lease.renter.name,
      leadEmail: lease.renter.email,
      leadPhone: '11966665555',
      proposedValue: 3000,
      notes: 'Tenho interesse.',
    }),
  )
  for (const lead of extraLeads)
    cy.then(() =>
      api('POST', `/marketplace/properties/${lease.propertyId}/inquiries`, undefined, {
        leadName: lead.name,
        leadEmail: lead.email,
        leadPhone: '11944443333',
        proposedValue: 2500,
        notes: 'Só consigo pagar 2.500.',
      }),
    )
  cy.then(() =>
    api<{ opportunities: { id: string }[] }>(
      'GET',
      `/crm/opportunities?q=${encodeURIComponent(lease.renter.email)}`,
      lease.agency.token,
    ),
  ).then(({ opportunities }) => {
    expect(opportunities, 'proposta no CRM').to.have.length(1)
    lease.opportunityId = opportunities[0].id
  })
  cy.then(() =>
    api('POST', `/crm/opportunities/${lease.opportunityId}/respond`, lease.agency.token, {
      action: 'ACCEPT',
      message: 'Aceita.',
    }),
  )

  if (stage === 'accepted') return cy.then(() => lease)

  const start = new Date()
  start.setUTCDate(1)
  start.setUTCMonth(start.getUTCMonth() + 1)
  const end = new Date(start)
  end.setUTCMonth(end.getUTCMonth() + leaseMonths)
  cy.then(() =>
    api<{ contract: { id: string; parties: { id: string; role: string }[] } }>(
      'POST',
      '/contracts',
      lease.agency.token,
      {
        opportunityId: lease.opportunityId,
        amount: 3000,
        type: 'RESIDENTIAL',
        dueDay: 5,
        startDate: saoPauloDate(start),
        endDate: saoPauloDate(end),
        adjustmentIndex: 'IPCA',
        guaranteeType: 'DEPOSIT',
        owner: {
          name: lease.owner.name,
          cpf: documents.owner,
          email: landlordEmail ?? lease.owner.email,
          phone: '11977776666',
        },
        tenant: {
          name: lease.renter.name,
          cpf: documents.renter,
          email: lease.renter.email,
          phone: '11966665555',
        },
      },
      201,
    ),
  ).then(({ contract }) => {
    lease.contractId = contract.id
    if (stage === 'draft') return
    const bytes = pdfBytes('Contrato')
    cy.wrap(sha256(bytes), { log: false })
      .then((hash) =>
        api<{ uploadUrl: string; uploadToken: string; headers?: Record<string, string> }>(
          'POST',
          `/contracts/${contract.id}/documents/uploads`,
          lease.agency.token,
          { name: 'Contrato.pdf', size: bytes.length, sha256: hash },
        ),
      )
      .then((authorization) => {
        signedPut(authorization, bytes)
        return api<{ document: { id: string } }>(
          'POST',
          `/contracts/${contract.id}/documents`,
          lease.agency.token,
          { uploadToken: authorization.uploadToken },
        )
      })
      .then(({ document }) => {
        for (const party of contract.parties)
          api('POST', `/contracts/${contract.id}/parties/${party.id}/sign`, lease.agency.token, {
            documentId: document.id,
          })
      })
  })
  if (stage === 'draft') return cy.then(() => lease)
  cy.then(() =>
    api<{ items: { id: string; type: string }[] }>(
      'GET',
      `/financial/charges?contractId=${lease.contractId}`,
      lease.agency.token,
    ),
  ).then(({ items }) => {
    lease.chargeId = items.find((item) => item.type === 'RECEIVABLE')!.id
  })
  return cy.then(() => lease)
}
