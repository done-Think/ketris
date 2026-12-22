import { waitForHydration } from '../../support/hydration'
import type {
  MaintenanceReviewEvidence,
  MaintenanceReviewFixtureResult,
} from '../../types/maintenance-fixtures'

const password = 'maintenance-local-e2e-password-123'
let fixture: MaintenanceReviewFixtureResult | null = null

beforeEach(() => cy.viewport(1440, 1000))
afterEach(() => {
  if (fixture) cy.task('cleanupMaintenanceFixtures', fixture.tenantIds)
  fixture = null
})

function login(email: string) {
  cy.clearCookies()
  cy.visit('/pt/login')
  waitForHydration('input[name="email"]')
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.get('button')
    .filter(':visible')
    .contains(/^Entrar$/)
    .click()
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}

function openTicket() {
  cy.then(() => cy.visit('/pt/dashboard/maintenance/' + fixture!.ticketId))
}

function startRating(score: number) {
  cy.then(() =>
    cy
      .get(`input[name="maintenance-ticket-review-start-${fixture!.ticketId}"][value="${score}"]`, {
        timeout: 90000,
      })
      .check({ force: true }),
  )
}

function rate(criterion: string, score: number) {
  cy.get(`input[name="maintenance-review-${criterion}"][value="${score}"]`).check({ force: true })
}

describe('Maintenance provider review', () => {
  it('lets the agency manager and the renter rate the provider, and shows the rating in the catalog', () => {
    cy.task<MaintenanceReviewFixtureResult>('seedMaintenanceReviewFixtures', {
      suffix: Date.now() + '-' + Math.floor(Math.random() * 10000),
      password,
    }).then((result) => {
      fixture = result
    })

    cy.then(() => login(fixture!.ownerEmail))
    openTicket()
    cy.contains('Como foi o serviço de Eletro Rápido E2E?', { timeout: 90000 }).should('be.visible')
    cy.contains(/^falta(m)? \d+ dias?$|^último dia$/).should('be.visible')
    startRating(4)
    cy.get('[role="dialog"]').within(() => {
      cy.contains('Qualidade').should('be.visible')
      cy.contains('Muito bom').should('be.visible')
      cy.contains('Atendimento').should('not.exist')
      cy.contains('button', 'Enviar avaliação').click()
      cy.contains('Dê uma nota de 1 a 5.').should('be.visible')
      rate('DEADLINE', 5)
      rate('PRICE', 3)
      cy.get('textarea').first().type('Chegou no horário e explicou o que trocou.')
      cy.contains('42/1000').should('be.visible')
      cy.contains('button', 'Enviar avaliação').click()
    })
    cy.contains('Avaliação enviada.').should('be.visible')
    cy.contains('Você avaliou Eletro Rápido E2E').should('be.visible')
    cy.contains('Qualidade 4').should('be.visible')
    cy.contains('Prazo 5').should('be.visible')
    cy.contains('Preço 3').should('be.visible')
    cy.contains('button', 'Editar avaliação').should('be.visible')

    cy.visit('/pt/dashboard/maintenance')
    cy.contains('button', 'Prestadores da imobiliária', { timeout: 90000 }).click()
    cy.get('[role="dialog"]').within(() => {
      cy.contains('1 chamado avaliado').should('be.visible')
      cy.get('[role="img"][aria-label="Nota média 4,0"]').should('be.visible')
      cy.contains('button', 'Ver avaliações').click()
    })
    cy.get('[role="dialog"]')
      .contains('Avaliações de Eletro Rápido E2E')
      .closest('[role="dialog"]')
      .within(() => {
        cy.contains('Imobiliária').should('be.visible')
        cy.contains('Chegou no horário e explicou o que trocou.').should('be.visible')
      })

    cy.then(() => login(fixture!.renterEmail))
    openTicket()
    startRating(2)
    cy.get('[role="dialog"]').within(() => {
      cy.contains('Qualidade').should('not.exist')
      cy.contains('Regular').should('be.visible')
      rate('RESOLUTION', 1)
      cy.contains('button', 'Enviar avaliação').click()
    })
    cy.contains('Você avaliou Eletro Rápido E2E').should('be.visible')

    cy.then(() =>
      cy
        .task<MaintenanceReviewEvidence[]>('readMaintenanceReviewEvidence', fixture!.ticketId)
        .should('deep.equal', [
          {
            authorRole: 'OWNER',
            comment: 'Chegou no horário e explicou o que trocou.',
            scores: { QUALITY: 4, DEADLINE: 5, PRICE: 3 },
          },
          { authorRole: 'RENTER', comment: null, scores: { SERVICE: 2, RESOLUTION: 1 } },
        ]),
    )
  })
})
