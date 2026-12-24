import type { AgendaFixtureSeedResult } from '../../types/agenda-fixtures'

const password = 'agenda-e2e-password-123'
const stamp = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
const moderatorEmail = `e2e-review-moderator-${stamp}@ketris.dev`
const viewerEmail = `e2e-review-viewer-${stamp}@ketris.dev`
const adminIds: string[] = []

function tomorrow() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function ownerToken(fixtures: AgendaFixtureSeedResult) {
  return cy
    .request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email: fixtures.ownerEmail, password },
      log: false,
    })
    .then(({ body }) => String(body.accessToken))
}

function completedVisitToken(fixtures: AgendaFixtureSeedResult, title: string) {
  return ownerToken(fixtures).then((accessToken) => {
    const headers = { Authorization: `Bearer ${accessToken}` }
    return cy
      .request({
        method: 'POST',
        url: '/api/agenda/events',
        headers,
        body: {
          title,
          kind: 'VISIT',
          propertyReference: 'Apto 31 - Rua da Moderação, 300',
          start: new Date(`${tomorrow()}T12:00:00`).toISOString(),
          durationMinutes: 60,
          participantName: 'Cliente Moderação',
          participantPhone: '11999999999',
        },
        log: false,
      })
      .then(({ body }) => {
        const eventId: string = body.event.id
        return cy
          .task('moveJourneyEventToPast', eventId, { log: false })
          .then(() =>
            cy.request({
              method: 'POST',
              url: `/api/agenda/events/${eventId}/outcome`,
              headers,
              body: {
                outcome: 'COMPLETED',
                visitInterest: 'HIGH',
                participantEmail: `cliente-${stamp}@example.test`,
              },
              log: false,
            }),
          )
          .then(() =>
            cy.request({
              method: 'GET',
              url: `/api/agenda/events/${eventId}/review-invitation`,
              headers,
              log: false,
            }),
          )
          .then(({ body: invitation }) => String(invitation.invitation.token))
      })
  })
}

function reviewVisit(token: string, comment: string) {
  cy.clearCookies()
  cy.intercept('POST', '**/api/reviews/invitations/*').as('review')
  cy.visit(`/pt/visit-review/${token}?score=4`)
  cy.contains('Como foi a sua visita?').should('be.visible')
  cy.get('[role="radiogroup"]').eq(1).find('label').eq(4).click()
  cy.get('textarea').first().type(comment, { delay: 0 })
}

function tenantLogin(email: string) {
  cy.visit('/pt/login')
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.get('button')
    .filter(':visible')
    .contains(/^Entrar$/)
    .click()
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}

function platformLogin(email: string) {
  cy.clearCookies()
  cy.visit('/pt/platform/login')
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.get('button[type="submit"]').click()
  cy.location('pathname', { timeout: 60000 }).should('eq', '/pt/platform')
}

function dialog() {
  return cy.get('[role="dialog"]').filter(':visible').last()
}

function chooseModerationReason(reason: string) {
  dialog().find('[role="combobox"]').click()
  cy.contains('[role="option"]', reason).click()
}

describe('Avaliações — filtro, moderação, resposta e contestação', () => {
  let fixtures: AgendaFixtureSeedResult | undefined

  before(() => {
    for (const [email, role] of [
      [moderatorEmail, 'ADMIN'],
      [viewerEmail, 'AGENT'],
    ] as const)
      cy.task<string>('seedPlatformAdmin', { email, password, role }, { log: false }).then((id) => {
        adminIds.push(id)
      })
  })
  after(() => {
    for (const id of adminIds) cy.task('cleanupPlatformAdmin', id, { log: false })
  })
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

  it('um comentário com telefone fica segurado, a moderação oculta o comentário e quem avaliou vê o aviso', () => {
    const data = fixtures!
    const comment = `Gostei da visita ${stamp}, me liga no (11) 98765-4321`
    let token = ''
    completedVisitToken(data, 'Visita moderação E2E').then((value) => {
      token = value
    })
    cy.then(() => reviewVisit(token, comment))
    cy.contains('Seu comentário tem um telefone.').should('be.visible')
    cy.contains('button', 'Enviar avaliação').click()
    cy.wait('@review').then(({ response }) => {
      expect(response?.statusCode).to.eq(201)
      expect(response?.body.moderationStatus).to.eq('PENDING')
      expect(response?.body.commentPublic).to.eq(true)
    })
    cy.contains('Sua avaliação está em análise pela equipe da Ketris').should('be.visible')

    platformLogin(viewerEmail)
    cy.visit('/pt/platform/reviews')
    cy.contains('Só administradores com acesso a dados pessoais moderam avaliações.').should(
      'be.visible',
    )

    platformLogin(moderatorEmail)
    cy.contains('a', 'Moderação').should('be.visible').click()
    cy.location('pathname').should('eq', '/pt/platform/reviews')
    cy.intercept('POST', '**/api/platform/review-moderation/*/decisions').as('decision')
    cy.contains('tr', stamp, { timeout: 60000 }).within(() => {
      cy.contains('Filtro: telefone').should('be.visible')
      cy.contains('button', 'Analisar').click()
    })
    dialog().within(() => {
      cy.contains('Analisar avaliação').should('be.visible')
      cy.contains('O filtro encontrou:').should('be.visible')
      cy.contains('Cliente Moderação').should('be.visible')
      cy.contains('button', 'Confirmar decisão').click()
      cy.contains('Escolha a decisão').should('be.visible')
      cy.contains('Ocultar só o comentário').click()
    })
    chooseModerationReason('Dado pessoal de terceiro')
    dialog().within(() => {
      cy.contains('button', 'Confirmar decisão').click()
    })
    cy.wait('@decision').then(({ request, response }) => {
      expect(response?.statusCode).to.eq(201)
      expect(request.body).to.include({ action: 'HIDE_COMMENT', reason: 'PERSONAL_DATA' })
    })
    cy.contains('Decisão registrada.').should('be.visible')
    cy.contains('tr', stamp).should('not.exist')
    cy.contains('button', 'Decididas').click()
    cy.contains('tr', stamp).should('contain.text', 'Comentário oculto')

    cy.clearCookies()
    cy.then(() => cy.visit(`/pt/visit-review/${token}`))
    cy.contains('A moderação da Ketris ocultou o seu comentário. A nota continua valendo.').should(
      'be.visible',
    )
    cy.contains('button', 'Alterar avaliação').should('not.exist')
  })

  it('um comentário limpo sai na hora, a gestora responde em público e pede a remoção', () => {
    const data = fixtures!
    const comment = `Atendimento atencioso ${stamp}, recomendo a imobiliária.`
    let token = ''
    completedVisitToken(data, 'Visita resposta E2E').then((value) => {
      token = value
    })
    cy.then(() => reviewVisit(token, comment))
    cy.contains('Seu comentário tem').should('not.exist')
    cy.contains('button', 'Enviar avaliação').click()
    cy.wait('@review').then(({ response }) => {
      expect(response?.statusCode).to.eq(201)
      expect(response?.body.moderationStatus).to.eq('APPROVED')
    })
    cy.contains('Obrigado, Cliente!').should('be.visible')

    cy.intercept('POST', '**/api/reviews/*/reply').as('reply')
    cy.intercept('POST', '**/api/reviews/*/dispute').as('dispute')
    tenantLogin(data.ownerEmail)
    cy.visit('/pt/dashboard/public-profile/agency')
    cy.contains('Avaliações recebidas', { timeout: 60000 }).scrollIntoView().should('be.visible')
    cy.contains('li', comment).as('row')
    cy.get('@row').within(() => {
      cy.contains('Imobiliária').should('be.visible')
      cy.contains('button', 'Responder').click()
      cy.get('textarea[name="body"]').type('Obrigada pela visita, foi um prazer atender você.', {
        delay: 0,
      })
      cy.contains('button', 'Publicar resposta').click()
    })
    cy.wait('@reply').its('response.statusCode').should('eq', 201)
    cy.contains('Resposta publicada.').should('be.visible')
    cy.get('@row').within(() => {
      cy.contains('Respondida').should('be.visible')
      cy.contains('button', 'Pedir remoção').click()
    })
    dialog().within(() => {
      cy.contains('Pedir remoção da avaliação').should('be.visible')
      cy.contains('Avaliação falsa').click()
      cy.get('textarea[name="details"]').type('curto', { delay: 0 })
      cy.contains('button', 'Enviar contestação').click()
      cy.contains('Use ao menos 20 caracteres.').should('be.visible')
      cy.get('textarea[name="details"]')
        .clear()
        .type('Não houve visita com este cliente na nossa agenda.', {
          delay: 0,
        })
      cy.contains('button', 'Enviar contestação').click()
    })
    cy.wait('@dispute').its('response.statusCode').should('eq', 201)
    cy.contains('Contestação enviada.').should('be.visible')
    cy.get('@row').within(() => {
      cy.contains('Contestação em análise').should('be.visible')
      cy.contains('button', 'Pedir remoção').should('not.exist')
    })

    platformLogin(moderatorEmail)
    cy.visit('/pt/platform/reviews')
    cy.contains('tr', stamp, { timeout: 60000 }).within(() => {
      cy.contains('Contestação: avaliação falsa').should('be.visible')
      cy.contains('button', 'Analisar').click()
    })
    cy.intercept('POST', '**/api/platform/review-moderation/*/decisions').as('decision')
    dialog().within(() => {
      cy.contains('Não houve visita com este cliente').should('be.visible')
      cy.contains('Manter no ar').click()
    })
    chooseModerationReason('Sem violação')
    dialog().within(() => {
      cy.contains('button', 'Confirmar decisão').click()
    })
    cy.wait('@decision').its('response.statusCode').should('eq', 201)
    cy.contains('Decisão registrada.').should('be.visible')

    tenantLogin(data.ownerEmail)
    cy.visit('/pt/dashboard/public-profile/agency')
    cy.contains('li', comment, { timeout: 60000 }).within(() => {
      cy.contains('Contestação recusada').should('be.visible')
    })
  })
})
