import { waitForHydration } from '../../support/hydration'
import { randomCpf, saoPauloDate } from '../../support/journey-data'
import { seedActiveLease, type ActiveLease } from '../../support/journey-seed'
import {
  api,
  dialog,
  enterCode,
  journeyPassword,
  newRun,
  open,
  typeUntilKept,
  uiLogin,
} from '../../support/journey-ui'
import type { AuthTestEmail } from '../../types/auth-mailbox'

// Day-to-day operations on top of an active lease, only through the screens: the proposals list,
// a lost proposal, editing the property, the finance overview, the visit outcome, a maintenance
// ticket opened by the renter and handled to the end, and brokers asking to join the agency.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

describeIsolated('Operações pelas telas — o dia a dia sobre uma locação ativa', () => {
  const run = newRun()
  const lostLead = {
    name: `Interessado Perdido ${run}`,
    email: `perdido-${run}@journey.example.test`,
  }
  const ticketTitle = `Chuveiro sem água quente ${run}`
  let lease: ActiveLease
  const tenants: string[] = []

  before(() => {
    seedActiveLease(run, 'Operacoes', { extraLeads: [lostLead] }).then((created) => {
      lease = created
      tenants.push(created.agency.tenantId)
    })
  })
  after(() => {
    if (tenants.length) cy.task('cleanupJourney', tenants, { log: false })
  })
  beforeEach(() => {
    cy.viewport(1440, 1000)
  })

  it('1. lista as propostas, busca pelo interessado e abre a negociação', () => {
    uiLogin(lease.agency.email)
    open('/pt/dashboard/proposals', '**/api/crm/opportunities?*')
    cy.contains('h4, h1', 'Propostas').should('be.visible')
    cy.get('[aria-label="Indicadores de propostas"]').should('be.visible')
    cy.contains(lease.renter.name).should('be.visible')
    cy.get('input[placeholder*="Buscar"]').filter(':visible').first().type('nao-existe-ninguem')
    cy.contains('Nenhuma oportunidade encontrada.').should('be.visible')
    cy.get('input[placeholder*="Buscar"]').filter(':visible').first().clear()
    cy.get('input[placeholder*="Buscar"]').filter(':visible').first().type(lease.renter.email)
    cy.contains(lease.renter.name).should('be.visible')
    cy.get('a[aria-label^="Visualizar"]').filter(':visible').first().click()
    cy.location('pathname').should('eq', `/pt/crm/opportunities/${lease.opportunityId}`)
    cy.contains(lease.renter.name).should('be.visible')
  })

  it('2. marca uma proposta nova como perdida pelo funil', () => {
    cy.then(() =>
      api<{ opportunities: { id: string }[] }>(
        'GET',
        `/crm/opportunities?q=${encodeURIComponent(lostLead.email)}`,
        lease.agency.token,
      ),
    ).then(({ opportunities }) => {
      uiLogin(lease.agency.email)
      cy.intercept('PATCH', '**/api/crm/opportunities/*').as('stage')
      open(`/pt/crm/opportunities/${opportunities[0].id}`, '**/api/crm/opportunities/*')
      cy.contains(lostLead.name).should('be.visible')
      cy.contains('button', 'Mover de etapa').click()
      cy.contains('[role="menuitem"]', /^Perdido$/).click()
      dialog().contains('Perdido').should('be.visible')
      dialog().contains('button', 'Confirmar mudança').click()
      cy.wait('@stage').its('response.body.opportunity.status').should('eq', 'REJECTED')
      cy.contains('Recusada').should('be.visible')
    })
  })

  it('3. edita o imóvel alugado e o novo valor aparece no detalhe', () => {
    uiLogin(lease.agency.email)
    cy.intercept('PATCH', '**/api/properties/*').as('updateProperty')
    open(`/pt/dashboard/properties/${lease.propertyId}/edit`, '**/api/properties/*')
    cy.get('input[name="title"]').should('have.value', lease.propertyTitle)
    cy.get('input[name="title"]').clear().type(`${lease.propertyTitle} reformado`)
    cy.get('button')
      .filter(':visible')
      .contains(/Valores|Preço|Valor/)
      .first()
      .click()
    cy.get('input[name="mainValue"]').clear().type('3400,00')
    cy.get('button')
      .filter(':visible')
      .contains(/Publicação/)
      .first()
      .click()
    cy.contains('button', 'Salvar alterações').click()
    cy.wait('@updateProperty').then(({ request, response }) => {
      expect(response?.statusCode).to.eq(200)
      expect(request.body.title).to.eq(`${lease.propertyTitle} reformado`)
      expect(Number(request.body.rentalPrice ?? request.body.price)).to.eq(3400)
    })
    open(`/pt/dashboard/properties/${lease.propertyId}`, '**/api/properties/*')
    cy.contains(`${lease.propertyTitle} reformado`).should('be.visible')
    // Rented, the property stays out of the marketplace.
    cy.contains('Alugado').should('be.visible')
    cy.contains('button', /^Publicar$/).should('not.exist')
    cy.contains('button, a, [role="tab"]', /^Valores$/).click()
    cy.contains(/3\.400/).should('be.visible')
  })

  it('4. mostra o financeiro do mês e exporta as movimentações', () => {
    // The seeded rent is due next month once day 5 has passed, so the month on screen would export
    // an empty CSV. A charge due today (São Paulo calendar) keeps the test valid on any day.
    const today = saoPauloDate(new Date())
    api('POST', '/financial/charges', lease.agency.token, {
      contractId: lease.contractId,
      description: `Cobrança do mês ${run}`,
      type: 'RECEIVABLE',
      amount: 150,
      dueDate: today,
      status: 'PENDING',
    })
    uiLogin(lease.agency.email)
    open('/pt/dashboard/finance', '**/api/financial/**')
    cy.contains('Financeiro').should('be.visible')
    for (const kpi of ['A receber', 'Inadimplência', 'Taxa de ocupação'])
      cy.contains(kpi).should('be.visible')
    cy.contains('Próximos vencimentos').should('be.visible')
    cy.contains(/3\.000,00/).should('be.visible')
    cy.contains('button', 'Exportar').click()
    const month = today.slice(0, 7)
    cy.readFile(`cypress/downloads/cobrancas-${month}.csv`, { timeout: 30000 }).should(
      'contain',
      'COB-',
    )
  })

  it('5. registra pela agenda o resultado de uma visita que já aconteceu', () => {
    const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
    start.setUTCHours(15, 0, 0, 0)
    api<{ event: { id: string } }>('POST', '/agenda/events', lease.agency.token, {
      title: `Visita resultado ${run}`,
      kind: 'VISIT',
      propertyId: lease.propertyId,
      responsibleId: lease.broker.userId,
      audience: 'ASSIGNED_AGENT',
      start: start.toISOString(),
      durationMinutes: 60,
      participantName: lostLead.name,
      participantPhone: '11944443333',
      outsideBusinessHoursConfirmed: true,
    }).then(({ event }) => cy.task('moveJourneyEventToPast', event.id, { log: false }))
    uiLogin(lease.agency.email)
    cy.intercept('POST', '**/api/agenda/events/*/outcome').as('outcome')
    open('/pt/dashboard/agenda', '**/api/agenda/events?*')
    cy.get('button').filter(':visible').contains(`Visita resultado ${run}`).click()
    dialog().contains('button', 'Registrar resultado').click()
    dialog().within(() => {
      cy.contains('button', 'Realizado').click()
      cy.contains('button', 'Salvar resultado').click()
      cy.contains('Informe o interesse do cliente').should('be.visible')
      cy.contains('button', /^Médio$/).click()
      cy.get('textarea').filter(':visible').first().type('Gostou, mas achou o valor alto.')
      cy.contains('button', 'Salvar resultado').click()
    })
    cy.wait('@outcome').its('response.body.event.status').should('eq', 'COMPLETED')
  })

  it('6. o inquilino abre um chamado e acompanha até confirmar a solução', () => {
    // The renter signs up and the agency links the account (covered in the profiles journey).
    cy.task('ensureRenterSystemTenant', null, { log: false })
    api('POST', '/register', undefined, {
      fullName: lease.renter.name,
      email: lease.renter.email,
      phone: `119${Math.floor(10000000 + Math.random() * 89999999)}`,
      password: journeyPassword,
      acceptTerms: true,
      locale: 'pt-BR',
      profile: 'renter',
      cpf: lease.renter.cpf,
    }).then((registered) => {
      cy.task<AuthTestEmail>('readAuthEmail', lease.renter.email, { log: false }).then(({ code }) =>
        api('POST', '/auth/email-verification-codes/verify', undefined, {
          email: lease.renter.email,
          tenantId: (registered as { tenantId: string }).tenantId,
          code,
        }),
      )
    })
    api<{ contract: { parties: { id: string; role: string }[] } }>(
      'GET',
      `/contracts/${lease.contractId}`,
      lease.agency.token,
    ).then(({ contract }) =>
      api(
        'POST',
        `/contracts/${lease.contractId}/parties/${contract.parties.find((party) => party.role === 'RENTER')!.id}/link-user`,
        lease.agency.token,
        { email: lease.renter.email },
      ),
    )

    uiLogin(lease.renter.email)
    cy.intercept('POST', '**/api/maintenance/tickets').as('createTicket')
    open('/pt/dashboard/maintenance', '**/api/maintenance/tickets?*')
    cy.contains('button', /Novo Chamado|Novo chamado/).click()
    dialog().within(() => {
      cy.get('[role="combobox"]').eq(0).click()
    })
    cy.get('[role="option"]').filter(':visible').first().click()
    dialog().within(() => {
      cy.get('[role="combobox"]').eq(1).click()
    })
    cy.contains('[role="option"]', 'Hidráulica').click()
    dialog().find('input[name="title"]').type(ticketTitle)
    dialog().find('textarea[name="description"]').type('O chuveiro parou de esquentar ontem.')
    dialog()
      .contains('button', /Criar Chamado|Abrir chamado|Enviar/)
      .click()
    cy.wait('@createTicket').then(({ response }) => {
      expect(response?.statusCode, JSON.stringify(response?.body)).to.eq(201)
      cy.wrap(response?.body.ticket.id as string).as('ticketId')
    })

    cy.get<string>('@ticketId').then((ticketId) => {
      cy.clearAllCookies()
      uiLogin(lease.agency.email)
      cy.intercept('POST', '**/api/maintenance/tickets/*/actions').as('action')
      open(`/pt/dashboard/maintenance/${ticketId}`, '**/api/maintenance/tickets/*')
      cy.contains(ticketTitle).should('be.visible')
      cy.contains('button', 'Definir prestador').click()
      dialog().within(() => {
        cy.get('input[name="name"]').type(`Eletricista ${run}`)
        cy.get('input[name="phone"]').type('11933332222')
        cy.contains('button', /^Confirmar$/).click()
      })
      cy.wait('@action').its('response.statusCode').should('eq', 200)
      for (const step of ['Iniciar atendimento', 'Concluir atendimento']) {
        cy.contains('button', step).click()
        dialog()
          .contains('button', /^Confirmar$/)
          .click()
        cy.wait('@action').its('response.statusCode').should('eq', 200)
      }

      cy.clearAllCookies()
      uiLogin(lease.renter.email)
      open(`/pt/dashboard/maintenance/${ticketId}`, '**/api/maintenance/tickets/*')
      cy.contains('Contestar resolução').should('be.visible')
      cy.contains('button', 'Finalizar chamado').click()
      dialog()
        .contains('button', /^Confirmar$/)
        .click()
      cy.wait('@action').its('response.body.ticket.status').should('eq', 'RESOLVED')
    })
  })

  it('7. corretores pedem para entrar na imobiliária; a gestora aprova um e recusa outro', () => {
    const company = `Imobiliária Operacoes ${run}`
    const brokers = [
      { name: `Corretora Aprovada ${run}`, email: `aprovada-${run}@journey.example.test` },
      { name: `Corretor Recusado ${run}`, email: `recusado-${run}@journey.example.test` },
    ]
    for (const broker of brokers) {
      cy.clearAllCookies()
      cy.intercept('POST', '**/api/register').as('register')
      cy.visit('/pt/register/details?profile=broker')
      waitForHydration('input[name="fullName"]')
      typeUntilKept('input[name="fullName"]', broker.name)
      typeUntilKept('input[name="email"]', broker.email)
      cy.get('input[name="phone"]').type(`119${Math.floor(10000000 + Math.random() * 89999999)}`)
      cy.get('input[name="document"]').type(randomCpf())
      cy.get('input[name="creci"]').type(`${Math.floor(100000 + Math.random() * 899999)}-F`)
      cy.get('input[placeholder="Busque pelo nome da imobiliária"]').type(company.slice(0, 30))
      cy.contains('[role="option"]', company, { timeout: 30000 }).click()
      cy.get('input[name="password"]').type(journeyPassword, { log: false })
      cy.get('input[name="passwordConfirmation"]').type(journeyPassword, { log: false })
      cy.get('input[name="acceptTerms"]').check()
      cy.contains('button', 'Criar conta').click()
      cy.wait('@register').its('response.statusCode').should('be.oneOf', [201, 202])
      cy.task<AuthTestEmail>('readAuthEmail', broker.email, { log: false }).then(({ code }) =>
        enterCode(code),
      )
      cy.contains('button', /^Confirmar$/).click()
      cy.contains('Cadastro enviado!', { timeout: 60000 }).should('be.visible')
    }
    cy.clearAllCookies()
    uiLogin(lease.agency.email)
    open('/pt/dashboard/team', '**/api/team*')
    cy.contains('Pedidos de vínculo').should('be.visible')
    cy.get(`button[aria-label="Aprovar vínculo de ${brokers[0].name}"]`).click()
    cy.contains(`${brokers[0].name} agora faz parte da equipe.`).should('exist')
    cy.get(`button[aria-label="Recusar vínculo de ${brokers[1].name}"]`).click()
    dialog().contains('button', 'Recusar pedido').click()
    cy.contains(`Pedido de ${brokers[1].name} recusado.`).should('exist')
    // Only the approved broker gets in.
    cy.clearAllCookies()
    uiLogin(brokers[0].email)
    cy.location('pathname').should('eq', '/pt/dashboard')
    cy.request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email: brokers[1].email, password: journeyPassword },
      failOnStatusCode: false,
    })
      .its('status')
      .should('be.oneOf', [401, 403])
  })
})
