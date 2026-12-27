import type { AgendaFixtureSeedResult } from '../../types/agenda-fixtures'

const password = 'agenda-e2e-password-123'
const clientEmail = 'cliente-avaliacao@example.test'
const tokenPattern = /\/visit-review\/([A-Za-z0-9_-]{43})/

function tomorrow() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function login(email: string) {
  cy.visit('/pt/login')
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.get('button')
    .filter(':visible')
    .contains(/^Entrar$/)
    .click()
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}
function openVisit(title: string) {
  cy.visit('/pt/dashboard/agenda')
  cy.contains('button', title, { timeout: 60000 }).scrollIntoView().click({ force: true })
}
function createPastVisit(fixtures: AgendaFixtureSeedResult, title: string) {
  return cy
    .request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email: fixtures.ownerEmail, password },
      log: false,
    })
    .then(({ body: auth }) =>
      cy.request({
        method: 'POST',
        url: '/api/agenda/events',
        headers: { Authorization: `Bearer ${auth.accessToken}` },
        body: {
          title,
          kind: 'VISIT',
          propertyReference: 'Apto 12 - Rua das Avaliações, 100',
          start: new Date(`${tomorrow()}T12:00:00`).toISOString(),
          durationMinutes: 60,
          participantName: 'Cliente Avaliação',
          participantPhone: '11999999999',
        },
        log: false,
      }),
    )
    .then(({ body }) => {
      const eventId: string = body.event.id
      return cy.task('moveJourneyEventToPast', eventId, { log: false }).then(() => eventId)
    })
}

describe('Agenda — convite de avaliação depois da visita', () => {
  let fixtures: AgendaFixtureSeedResult | undefined
  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    cy.task<AgendaFixtureSeedResult>(
      'seedAgendaFixtures',
      { suffix, password },
      { log: false },
    ).then((data) => {
      fixtures = data
    })
  })
  afterEach(() => {
    if (fixtures) cy.task('cleanupAgendaFixtures', fixtures.tenantIds, { log: false })
    fixtures = undefined
  })

  it('a equipe marca a visita como realizada e o cliente avalia corretor e imobiliária pelo link único', () => {
    const data = fixtures!
    const title = 'Visita para avaliar E2E'
    let token = ''
    createPastVisit(data, title)
    cy.intercept('POST', '**/api/agenda/events/*/outcome').as('outcome')
    login(data.ownerEmail)
    openVisit(title)
    cy.contains('button', 'Registrar resultado').click()
    cy.contains('[role="dialog"]', 'O que aconteceu').within(() => {
      cy.contains('button', 'Realizado').click()
      cy.contains('button', 'Alto').click()
      cy.get('input[name="email"]').type('cliente@')
      cy.contains('button', 'Salvar resultado').click()
      cy.contains('Informe um e-mail válido').should('be.visible')
      cy.get('input[name="email"]').clear().type(clientEmail)
      cy.contains('button', 'Salvar resultado').click()
    })
    cy.wait('@outcome').then(({ request, response }) => {
      expect(response?.statusCode).to.eq(200)
      expect(request.body.participantEmail).to.eq(clientEmail)
    })
    cy.contains('Convite de avaliação').should('be.visible')
    cy.contains('Aguardando').should('be.visible')
    cy.contains('Enviamos o convite para c•••@example.test').should('be.visible')
    cy.contains('a', 'Enviar pelo WhatsApp')
      .should('have.attr', 'href')
      .then((href) => {
        const message = decodeURIComponent(String(href))
        expect(String(href)).to.match(/^https:\/\/wa\.me\/5511999999999\?text=/)
        const match = message.match(tokenPattern)
        expect(match, 'link de avaliação na mensagem').to.not.equal(null)
        token = match![1]
      })

    cy.clearCookies()
    cy.intercept('POST', '**/api/reviews/invitations/*').as('review')
    cy.then(() => cy.visit(`/pt/visit-review/${token}?score=5`))
    cy.contains('Como foi a sua visita?').should('be.visible')
    cy.get('[role="radiogroup"]').eq(0).find('input[value="5"]').should('be.checked')
    cy.contains('button', 'Enviar avaliação').click()
    cy.contains('Escolha de 1 a 5 estrelas').should('be.visible')
    cy.get('[role="radiogroup"]').eq(1).find('label').eq(3).click()
    cy.get('textarea').first().type('Atendimento atencioso do começo ao fim.')
    cy.contains('button', 'Enviar avaliação').click()
    cy.wait('@review').then(({ response }) => {
      expect(response?.statusCode).to.eq(201)
      expect(response?.body.state).to.eq('REVIEWED')
      expect(response?.body.broker.reviewScores).to.deep.eq([{ criterion: 'SERVICE', score: 5 }])
      expect(response?.body.agency.reviewScores).to.deep.eq([{ criterion: 'SERVICE', score: 4 }])
    })
    cy.contains('Obrigado, Cliente!').should('be.visible')
    cy.contains('button', 'Alterar avaliação').should('be.visible')
    cy.then(() =>
      cy.request({
        method: 'POST',
        url: `/api/reviews/invitations/${token}`,
        body: {
          broker: [{ criterion: 'SERVICE', score: 1 }],
          agency: [{ criterion: 'SERVICE', score: 1 }],
        },
        failOnStatusCode: false,
        log: false,
      }),
    )
      .its('status')
      .should('eq', 409)

    login(data.ownerEmail)
    openVisit(title)
    cy.contains('Convite de avaliação').should('be.visible')
    cy.contains('Avaliado').should('be.visible')
    cy.contains('O cliente já avaliou esta visita.').should('be.visible')
  })

  it('o link errado não mostra nenhum dado da visita', () => {
    cy.visit(`/pt/visit-review/${'A'.repeat(43)}`)
    cy.contains('Não encontramos este convite').should('be.visible')
    cy.contains('Como foi a sua visita?').should('not.exist')
  })
})
