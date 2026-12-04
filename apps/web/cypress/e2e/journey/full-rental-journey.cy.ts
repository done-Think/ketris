import { API_CONTRACT_HEADER, API_CONTRACT_VERSION } from '../../../src/shared/config/api-contract'
import type { AuthTestEmail } from '../../types/auth-mailbox'
import type { JourneyEvidence } from '../../types/journey-fixtures'
import type { TeamInvitationEmail } from '../../types/team-fixtures'

// Jornada completa de locação pela API real, em ordem: a imobiliária se cadastra, monta o time,
// cadastra proprietário e imóvel, publica no marketplace, recebe a proposta de um interessado,
// agenda e realiza a visita, aceita a proposta, gera e assina o contrato, recebe o aluguel,
// abre e conclui uma manutenção, pede verificação de identidade e encerra a locação. Cada passo
// usa o resultado do anterior, então uma regressão em qualquer módulo quebra a jornada inteira.

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
type Body = Record<string, unknown>

const run = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const password = 'jornada-local-e2e-senha-123'
const people = {
  agency: { name: 'Gestora Jornada', email: `gestora-${run}@journey.example.test` },
  broker: { name: 'Corretor Jornada', email: `corretor-${run}@journey.example.test` },
  owner: { name: 'Proprietária Jornada', email: `proprietaria-${run}@journey.example.test` },
  renter: { name: 'Inquilino Jornada', email: `inquilino-${run}@journey.example.test` },
}

function checkDigits(base: number[], weights: number[]) {
  const sum = base.reduce((total, digit, index) => total + digit * weights[index], 0)
  const rest = sum % 11
  return rest < 2 ? 0 : 11 - rest
}
function randomDigits(length: number) {
  return Array.from({ length }, () => Math.floor(Math.random() * 10))
}
function cpf() {
  const base = randomDigits(9)
  const first = checkDigits(base, [10, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigits([...base, first], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return [...base, first, second].join('')
}
function cnpj() {
  const base = [...randomDigits(8), 0, 0, 0, 1]
  const first = checkDigits(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigits([...base, first], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return [...base, first, second].join('')
}
const documents = { agency: cnpj(), broker: cpf(), owner: cpf(), renter: cpf() }

function api<T = Body>(
  method: Method,
  url: string,
  token?: string,
  body?: unknown,
  status = 0,
): Cypress.Chainable<T> {
  return cy
    .request<T>({
      method,
      url: `/api${url}`,
      body: body as Cypress.RequestBody,
      // Rotas de escrita conferem a origem, como acontece no navegador.
      headers: {
        Origin: Cypress.config('baseUrl') ?? '',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      failOnStatusCode: false,
      log: false,
    })
    .then((response) => {
      const ok = status ? response.status === status : response.status < 400
      expect(ok, `${method} ${url} → ${response.status} ${JSON.stringify(response.body)}`).to.eq(
        true,
      )
    })
    .its('body', { log: false })
}
function login(email: string) {
  return api<{ accessToken: string; user: { id: string } }>('POST', '/auth/login', undefined, {
    email,
    password,
  })
}
async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
function pdf(name: string) {
  return new TextEncoder().encode(`%PDF-1.7\n% ${name} ${run}\n%%EOF\n`)
}
// Envia o arquivo para a URL assinada (simulador S3 local) como o navegador faz.
function signedPut(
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
// Datas de negócio (vencimento, pagamento) seguem o calendário de São Paulo, não o UTC.
function isoDate(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(date)
}
// Próximo dia útil às 10h (São Paulo), com folga para a antecedência mínima da agenda.
function nextBusinessMorning() {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + 2)
  while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1)
  date.setUTCHours(13, 0, 0, 0)
  return date
}

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

describeIsolated('Jornada completa — do cadastro da imobiliária ao fim da locação', () => {
  const state: Record<string, string> = {}
  const tokens: Record<string, string> = {}
  let platformAdminId = ''

  after(() => {
    if (state.tenantId) cy.task('cleanupJourney', [state.tenantId], { log: false })
    if (platformAdminId) cy.task('cleanupPlatformAdmin', platformAdminId, { log: false })
  })

  it('1. a imobiliária se cadastra, confirma o e-mail e entra', () => {
    api<{ outcome: string; tenantId: string; emailSent: boolean }>(
      'POST',
      '/register',
      undefined,
      {
        fullName: people.agency.name,
        email: people.agency.email,
        phone: '11988887777',
        password,
        acceptTerms: true,
        locale: 'pt-BR',
        profile: 'agency',
        companyName: `Imobiliária Jornada ${run}`,
        cnpj: documents.agency,
      },
      201,
    ).then((body) => {
      expect(body.outcome).to.eq('PENDING_EMAIL_VERIFICATION')
      expect(body.emailSent).to.eq(true)
      state.tenantId = body.tenantId
    })
    // Sem e-mail confirmado o login não entrega sessão: só reenvia o código.
    api<{ outcome: string }>('POST', '/auth/login', undefined, {
      email: people.agency.email,
      password,
    }).then((body) => {
      expect(body.outcome).to.eq('PENDING_EMAIL_VERIFICATION')
      expect(body).not.to.have.property('accessToken')
    })
    cy.task<AuthTestEmail>('readAuthEmail', people.agency.email, { log: false }).then(
      ({ code }) => {
        api('POST', '/auth/email-verification-codes/verify', undefined, {
          email: people.agency.email,
          tenantId: state.tenantId,
          code,
        })
      },
    )
    login(people.agency.email).then((body) => {
      tokens.agency = body.accessToken
      state.agencyUserId = body.user.id
    })
  })

  it('2. monta o time: convida um corretor e cria a conta da proprietária', () => {
    api('POST', '/team/invitations', tokens.agency, {
      name: people.broker.name,
      email: people.broker.email,
      locale: 'pt-BR',
    })
    cy.task<TeamInvitationEmail>('readTeamInvitationEmail', people.broker.email, {
      log: false,
    }).then(({ invitationUrl }) => {
      const token = new URL(invitationUrl).searchParams.get('token')
      expect(token, 'token do convite').to.be.a('string')
      api('POST', '/team/invitations/accept', undefined, {
        token,
        password,
        document: documents.broker,
      })
    })
    login(people.broker.email).then((body) => {
      tokens.broker = body.accessToken
      state.brokerId = body.user.id
    })
    api<{ user: { id: string } }>('POST', '/auth/users', tokens.agency, {
      name: people.owner.name,
      email: people.owner.email,
      password,
      role: 'PROPERTY_OWNER',
    }).then((body) => {
      state.ownerUserId = body.user.id
    })
    api<{ members?: { email: string }[]; items?: { email: string }[] }>(
      'GET',
      '/team',
      tokens.agency,
    ).then((body) => {
      expect(JSON.stringify(body)).to.contain(people.broker.email)
    })
  })

  it('3. cadastra proprietária e interessado no CRM', () => {
    api<{ contact: { id: string } }>('POST', '/crm/contacts', tokens.agency, {
      name: people.owner.name,
      email: people.owner.email,
      phone: '11977776666',
      type: 'OWNER',
    }).then((body) => {
      state.ownerContactId = body.contact.id
    })
    api<{ contact: { id: string } }>('POST', '/crm/contacts', tokens.agency, {
      name: people.renter.name,
      email: people.renter.email,
      phone: '11966665555',
      type: 'RENTER',
    }).then((body) => {
      state.renterContactId = body.contact.id
      api('POST', `/crm/contacts/${body.contact.id}/interactions`, tokens.agency, {
        channel: 'WHATSAPP',
        requestId: crypto.randomUUID(),
      })
    })
  })

  it('4. cadastra o imóvel com foto e publica no marketplace', () => {
    cy.fixture('journey-photo.jpg', 'base64').then((base64: string) => {
      const form = new FormData()
      form.append('file', Cypress.Blob.base64StringToBlob(base64, 'image/jpeg'), 'fachada.jpg')
      cy.wrap(
        fetch(`${Cypress.config('baseUrl')}/api/properties/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokens.agency}`,
            [API_CONTRACT_HEADER]: API_CONTRACT_VERSION,
          },
          body: form,
        }).then(async (response) => ({ status: response.status, body: await response.json() })),
        { log: false },
      ).then((response) => {
        const { status, body } = response as { status: number; body: { media: { url: string } } }
        expect(status, JSON.stringify(body)).to.eq(201)
        state.mediaUrl = body.media.url
      })
    })
    cy.then(() =>
      api<{ property: { id: string; status: string } }>('POST', '/properties', tokens.agency, {
        ownerId: state.ownerUserId,
        ownerContactId: state.ownerContactId,
        brokerIds: [state.brokerId],
        title: `Apartamento Jornada ${run}`,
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
          amenities: ['FURNISHED', 'PET_FRIENDLY'],
          negotiationTerms: 'Aceita negociação para contrato de 30 meses.',
          negotiationConditions: ['RENT_NEGOTIABLE', 'REQUIRES_DEPOSIT'],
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
        media: [{ url: state.mediaUrl, type: 'photo', position: 0 }],
      }),
    ).then((body) => {
      state.propertyId = body.property.id
    })
    cy.then(() => api('POST', `/properties/${state.propertyId}/publish`, tokens.agency))
    cy.then(() =>
      api<{ property: { status: string } }>(
        'GET',
        `/properties/${state.propertyId}`,
        tokens.agency,
      ),
    ).then((body) => {
      expect(body.property.status).to.eq('PUBLISHED')
    })
    // O corretor vinculado enxerga o imóvel.
    cy.then(() => api('GET', `/properties/${state.propertyId}`, tokens.broker))
  })

  it('5. um interessado encontra o imóvel no marketplace e envia proposta', () => {
    cy.then(() => api('GET', `/marketplace/properties/${state.propertyId}`))
    api('POST', `/marketplace/properties/${state.propertyId}/inquiries`, undefined, {
      leadName: people.renter.name,
      leadEmail: people.renter.email,
      leadPhone: '11966665555',
      proposedValue: 3000,
      notes: 'Tenho interesse para morar a partir do mês que vem.',
    })
    api<{ opportunities: { id: string; status: string }[] }>(
      'GET',
      `/crm/opportunities?q=${encodeURIComponent(people.renter.email)}`,
      tokens.agency,
    ).then((body) => {
      const opportunity = body.opportunities.find((item) =>
        JSON.stringify(item).includes(people.renter.email),
      )
      expect(opportunity, 'proposta no CRM').not.to.eq(undefined)
      expect(opportunity!.status).to.eq('SENT')
      state.opportunityId = opportunity!.id
    })
  })

  it('6. agenda a visita, remarca e registra o resultado', () => {
    const start = nextBusinessMorning()
    api<{ event: { id: string } }>('POST', '/agenda/events', tokens.agency, {
      title: `Visita ${people.renter.name}`,
      kind: 'VISIT',
      propertyId: state.propertyId,
      responsibleId: state.brokerId,
      audience: 'ASSIGNED_AGENT',
      start: start.toISOString(),
      durationMinutes: 60,
      participantName: people.renter.name,
      participantPhone: '11966665555',
      notes: 'Levar as chaves.',
    }).then((body) => {
      state.eventId = body.event.id
    })
    cy.then(() => {
      const later = new Date(start.getTime() + 60 * 60 * 1000)
      api('POST', `/agenda/events/${state.eventId}/reschedule`, tokens.agency, {
        start: later.toISOString(),
        durationMinutes: 60,
      })
    })
    cy.then(() => cy.task('moveJourneyEventToPast', state.eventId, { log: false }))
    cy.then(() =>
      api<{ event: { status: string } }>(
        'POST',
        `/agenda/events/${state.eventId}/outcome`,
        tokens.agency,
        { outcome: 'COMPLETED', visitInterest: 'HIGH', notes: 'Gostou e quer fechar.' },
      ),
    ).then((body) => {
      expect(body.event.status).to.eq('COMPLETED')
    })
  })

  it('7. negocia e aceita a proposta', () => {
    api('POST', `/crm/opportunities/${state.opportunityId}/respond`, tokens.agency, {
      action: 'REQUEST_INFORMATION',
      message: 'Aceitam 30 meses com caução?',
    })
    api<{ opportunity: { status: string } }>(
      'POST',
      `/crm/opportunities/${state.opportunityId}/respond`,
      tokens.agency,
      { action: 'ACCEPT', message: 'Proposta aceita pela proprietária.' },
    ).then((body) => {
      expect(body.opportunity.status).to.eq('ACCEPTED')
    })
    api<{ items: { id: string }[] }>('GET', '/contracts/opportunities', tokens.agency).then(
      (body) => {
        expect(body.items.map((item) => item.id)).to.include(state.opportunityId)
      },
    )
  })

  it('8. gera o contrato, anexa o PDF e as duas partes assinam', () => {
    const start = new Date()
    start.setUTCDate(1)
    start.setUTCMonth(start.getUTCMonth() + 1)
    const end = new Date(start)
    end.setUTCMonth(end.getUTCMonth() + 30)
    api<{ contract: { id: string; status: string; parties: { id: string; role: string }[] } }>(
      'POST',
      '/contracts',
      tokens.agency,
      {
        opportunityId: state.opportunityId,
        amount: 3000,
        type: 'RESIDENTIAL',
        dueDay: 5,
        startDate: isoDate(start),
        endDate: isoDate(end),
        adjustmentIndex: 'IPCA',
        guaranteeType: 'DEPOSIT',
        notes: 'Contrato gerado pela jornada E2E.',
        owner: {
          name: people.owner.name,
          cpf: documents.owner,
          email: people.owner.email,
          phone: '11977776666',
        },
        tenant: {
          name: people.renter.name,
          cpf: documents.renter,
          email: people.renter.email,
          phone: '11966665555',
        },
      },
      201,
    ).then((body) => {
      expect(body.contract.status).not.to.eq('ACTIVE')
      state.contractId = body.contract.id
      state.landlordPartyId = body.contract.parties.find((p) => p.role === 'LANDLORD')!.id
      state.renterPartyId = body.contract.parties.find((p) => p.role === 'RENTER')!.id
    })
    const bytes = pdf('Contrato de locação')
    cy.wrap(sha256(bytes), { log: false }).then((hash) => {
      api<{ uploadUrl: string; uploadToken: string; headers?: Record<string, string> }>(
        'POST',
        `/contracts/${state.contractId}/documents/uploads`,
        tokens.agency,
        { name: 'Contrato.pdf', size: bytes.length, sha256: hash },
      ).then((authorization) => {
        signedPut(authorization, bytes)
        api<{ document: { id: string } }>(
          'POST',
          `/contracts/${state.contractId}/documents`,
          tokens.agency,
          { uploadToken: authorization.uploadToken },
        ).then((body) => {
          state.documentId = body.document.id
        })
      })
    })
    cy.then(() =>
      api(
        'POST',
        `/contracts/${state.contractId}/parties/${state.landlordPartyId}/sign`,
        tokens.agency,
        {
          documentId: state.documentId,
        },
      ),
    )
    cy.then(() =>
      api<{ contract: { status: string } }>(
        'POST',
        `/contracts/${state.contractId}/parties/${state.renterPartyId}/sign`,
        tokens.agency,
        { documentId: state.documentId },
      ),
    ).then((body) => {
      expect(body.contract.status).to.eq('ACTIVE')
    })
    cy.then(() => api('GET', `/contracts/${state.contractId}/history`, tokens.agency))
  })

  it('9. recebe o aluguel com comprovante, estorna, recebe de novo e lança o repasse', () => {
    api<{ items: { id: string; status: string; amount: number; type: string }[] }>(
      'GET',
      `/financial/charges?contractId=${state.contractId}`,
      tokens.agency,
    ).then((body) => {
      const rent = body.items.find((item) => item.type === 'RECEIVABLE')
      expect(rent, 'cobrança gerada na ativação').not.to.eq(undefined)
      expect(Number(rent!.amount)).to.eq(3000)
      state.chargeId = rent!.id
    })
    const receipt = pdf('Comprovante PIX')
    const pay = () =>
      cy.wrap(sha256(receipt), { log: false }).then((hash) =>
        api<{ uploadUrl: string; uploadToken: string; headers?: Record<string, string> }>(
          'POST',
          `/financial/charges/${state.chargeId}/receipt-uploads`,
          tokens.agency,
          {
            name: 'Comprovante.pdf',
            contentType: 'application/pdf',
            size: receipt.length,
            sha256: hash,
          },
        ).then((authorization) => {
          signedPut(authorization, receipt)
          return api<{ charge: { status: string } }>(
            'POST',
            `/financial/charges/${state.chargeId}/payment`,
            tokens.agency,
            {
              paidAt: isoDate(new Date()),
              paymentMethod: 'PIX',
              receiptUploadToken: authorization.uploadToken,
            },
          )
        }),
      )
    pay().then((body) => expect(body.charge.status).to.eq('PAID'))
    cy.then(() =>
      api<{ charge: { status: string } }>(
        'POST',
        `/financial/charges/${state.chargeId}/payment-reversal`,
        tokens.agency,
        { reason: 'PIX devolvido pelo banco na jornada E2E.' },
      ),
    ).then((body) => expect(body.charge.status).not.to.eq('PAID'))
    cy.then(() => pay()).then((body) => expect(body.charge.status).to.eq('PAID'))
    api<{ charge: { id: string } }>('POST', '/financial/charges', tokens.agency, {
      contractId: state.contractId,
      description: 'Repasse à proprietária',
      type: 'PAYABLE',
      amount: 2700,
      dueDate: isoDate(new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)),
      status: 'PENDING',
    }).then((body) => {
      state.payableId = body.charge.id
    })
    cy.then(() => api('GET', `/financial/charges/${state.chargeId}/history`, tokens.agency))
    api('GET', '/financial/summary', tokens.agency)
    cy.request({
      url: `/api/financial/charges/export?month=${new Date().toISOString().slice(0, 7)}&locale=pt-BR`,
      headers: { Authorization: `Bearer ${tokens.agency}` },
      log: false,
    })
      .its('status')
      .should('eq', 200)
  })

  it('10. abre, agenda, atende e conclui um chamado de manutenção', () => {
    api<{ ticket: { id: string; status: string } }>('POST', '/maintenance/tickets', tokens.agency, {
      contractId: state.contractId,
      propertyId: state.propertyId,
      category: 'PLUMBING',
      priority: 'HIGH',
      title: 'Vazamento na pia da cozinha',
      description: 'Inquilino relatou vazamento constante embaixo da pia.',
    }).then((body) => {
      state.ticketId = body.ticket.id
    })
    cy.then(() =>
      api('POST', `/maintenance/tickets/${state.ticketId}/actions`, tokens.agency, {
        action: 'provider',
        provider: { name: 'Hidráulica Jornada', phone: '11955554444' },
      }),
    )
    cy.then(() =>
      api('POST', `/maintenance/tickets/${state.ticketId}/actions`, tokens.agency, {
        action: 'schedule',
        scheduledAt: nextBusinessMorning().toISOString(),
      }),
    )
    cy.then(() =>
      api('POST', `/maintenance/tickets/${state.ticketId}/notes`, tokens.agency, {
        message: 'Prestador confirmou a visita.',
      }),
    )
    for (const action of ['start', 'complete', 'confirm'])
      cy.then(() =>
        api('POST', `/maintenance/tickets/${state.ticketId}/actions`, tokens.agency, { action }),
      )
    cy.then(() =>
      api<{ ticket: { status: string } }>(
        'GET',
        `/maintenance/tickets/${state.ticketId}`,
        tokens.agency,
      ),
    ).then((body) => {
      expect(body.ticket.status).to.eq('RESOLVED')
    })
    cy.then(() => api('GET', `/maintenance/tickets/${state.ticketId}/activities`, tokens.agency))
  })

  it('11. pede a verificação de identidade (Face Check) do inquilino', () => {
    api<{ session: { id: string } }>('POST', '/face_check/sessions', tokens.agency, {
      propertyId: state.propertyId,
      purpose: 'RENT',
      personName: people.renter.name,
      cpf: documents.renter,
      reference: `Locação ${run}`,
      contact: people.renter.email,
      acceptedDocument: 'ANY',
      expiresInHours: 48,
    }).then((body) => {
      state.faceCheckId = body.session.id
    })
    cy.task<{ invitationUrl?: string }>('readFaceCheckInvitationEmail', people.renter.email, {
      log: false,
    }).then((email) => {
      expect(JSON.stringify(email)).to.contain('face')
    })
    cy.then(() => api('GET', `/face_check/sessions/${state.faceCheckId}`, tokens.agency))
  })

  it('12. painéis da imobiliária e da plataforma refletem a operação', () => {
    api('GET', '/dashboard/overview', tokens.agency)
    api('GET', '/agency-dashboard/overview', tokens.agency)
    const adminEmail = `admin-${run}@journey.example.test`
    cy.task<string>('seedPlatformAdmin', { email: adminEmail, password }, { log: false }).then(
      (id) => {
        platformAdminId = id
      },
    )
    api<{ accessToken: string }>('POST', '/platform/login', undefined, {
      email: adminEmail,
      password,
    }).then((body) => {
      api('GET', `/platform/tenants/${state.tenantId}`, body.accessToken).then((tenant) => {
        expect(JSON.stringify(tenant)).to.contain(state.tenantId)
      })
      api('GET', '/platform/overview', body.accessToken)
    })
  })

  it('13. encerra a locação e confere tudo o que ficou gravado', () => {
    api<{ contract: { status: string } }>(
      'POST',
      `/contracts/${state.contractId}/close`,
      tokens.agency,
      { reason: 'Fim da locação simulada pela jornada E2E.' },
    ).then((body) => {
      expect(body.contract.status).to.eq('CLOSED')
    })
    cy.task<JourneyEvidence>(
      'readJourneyEvidence',
      { tenantId: state.tenantId, contractId: state.contractId, propertyId: state.propertyId },
      { log: false },
    ).then((evidence) => {
      expect(evidence.tenant?.cnpj).to.eq(documents.agency)
      expect(evidence.userRoles).to.include.members(['OWNER', 'AGENT', 'PROPERTY_OWNER'])
      expect(evidence.property?.mediaCount).to.eq(1)
      expect(evidence.opportunity?.status).to.eq('ACCEPTED')
      expect(evidence.contract).to.include({ status: 'CLOSED', signatureCount: 2 })
      expect(evidence.contract?.documentCount).to.be.at.least(1)
      expect(evidence.contract?.partyRoles).to.deep.eq(['LANDLORD', 'RENTER'])
      expect(evidence.contract?.auditActions).to.include.members(['CREATED', 'CLOSED'])
      const rent = evidence.charges.find((charge) => charge.type === 'RECEIVABLE')
      expect(rent).to.include({ status: 'PAID', amount: 3000 })
      expect(rent?.receiptCount).to.be.at.least(1)
      expect(evidence.charges.some((charge) => charge.type === 'PAYABLE')).to.eq(true)
      expect(evidence.maintenance).to.have.length(1)
      expect(evidence.maintenance[0].status).to.eq('RESOLVED')
      expect(evidence.agenda).to.deep.include({ kind: 'VISIT', status: 'COMPLETED' })
      expect(evidence.faceCheckSessions).to.have.length(1)
    })
  })

  it('14. as telas principais abrem com os dados da jornada', () => {
    cy.viewport(1440, 1000)
    cy.visit('/pt/login')
    cy.get('input[name="email"]').type(people.agency.email)
    cy.get('input[name="password"]').type(password, { log: false })
    cy.get('button')
      .filter(':visible')
      .contains(/^Entrar$/)
      .click()
    cy.location('pathname', { timeout: 90000 }).should('eq', '/pt/dashboard')
    cy.then(() => {
      cy.visit(`/pt/dashboard/properties/${state.propertyId}`)
      cy.contains(`Apartamento Jornada ${run}`).should('be.visible')
      cy.visit(`/pt/dashboard/contracts/${state.contractId}`)
      cy.contains('Contrato encerrado').should('be.visible')
      cy.visit(`/pt/dashboard/finance/charges/${state.chargeId}`)
      cy.contains('3.000,00').should('be.visible')
      cy.visit(`/pt/dashboard/maintenance/${state.ticketId}`)
      cy.contains('Vazamento na pia da cozinha').should('be.visible')
    })
  })
})
