import { waitForHydration } from '../../support/hydration'
import { publishProperty } from '../../support/journey-seed'
import {
  newRun,
  open,
  registerAgency,
  uiLogin,
  type RegisteredAgency,
} from '../../support/journey-ui'

// The public site as a visitor sees it, in Portuguese and English, on desktop and on a phone:
// finding a published property, its photo, the directories, the privacy policy and a missing
// page; then the same agency signing in on a phone and in English.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

// The gallery draws the cover photo as a CSS background: the photo must point to a real image.
function expectCoverPhoto() {
  cy.get('button[aria-label="Abrir galeria de fotos do imóvel"]', { timeout: 60000 })
    .should('have.css', 'background-image')
    .and('match', /^url\(/)
    .then((background) => {
      const url = String(background).replace(/^url\("?|"?\)$/g, '')
      cy.request({ url, encoding: 'binary' }).then((response) => {
        expect(response.status, url).to.eq(200)
        expect(response.headers['content-type'], url).to.match(/^image\//)
        expect(response.body.length, url).to.be.greaterThan(100)
      })
    })
}

describeIsolated('Site público — visitante, celular e inglês', () => {
  const run = newRun()
  const title = `Studio Público ${run}`
  let agency: RegisteredAgency
  let propertyId = ''

  before(() => {
    registerAgency(run, 'Publica').then((created) => {
      agency = created
      publishProperty(created.token, { title }).then((id) => {
        propertyId = id
      })
    })
  })
  after(() => {
    if (agency) cy.task('cleanupJourney', [agency.tenantId], { log: false })
  })

  it('1. o visitante busca imóveis para alugar e abre o anúncio com a foto', () => {
    cy.viewport(1440, 1000)
    cy.intercept('GET', '**/api/marketplace/properties?*').as('results')
    cy.visit(`/pt/imoveis?purpose=rent&q=${encodeURIComponent(title)}`)
    cy.wait('@results', { timeout: 120000 })
      .its('response.body')
      .then((body) => expect(JSON.stringify(body)).to.contain(propertyId))
    cy.contains(title, { timeout: 60000 }).should('be.visible').click()
    cy.location('pathname', { timeout: 60000 }).should('include', propertyId)
    cy.contains('h1', title).should('be.visible')
    cy.contains(/3\.200/).should('be.visible')
    expectCoverPhoto()
  })

  it('2. as listas públicas de imobiliárias e corretores abrem e filtram', () => {
    cy.viewport(1440, 1000)
    for (const [path, heading, placeholder] of [
      ['/pt/imobiliarias', 'Imobiliárias', 'Nome, CRECI, região ou cobertura'],
      ['/pt/corretores', 'Corretores', 'Nome, CRECI, bairro ou região'],
    ]) {
      cy.visit(path)
      cy.contains('h1, h2', heading, { timeout: 60000 }).should('be.visible')
      cy.get(`input[placeholder="${placeholder}"]`).type('nenhum-resultado-xyz')
      cy.contains(/Nenhuma imobiliária encontrada|Nenhum corretor encontrado/, {
        timeout: 30000,
      }).should('be.visible')
    }
  })

  it('3. o rodapé leva à política de privacidade e um endereço inexistente mostra 404', () => {
    cy.viewport(1440, 1000)
    cy.visit('/pt')
    cy.contains('footer a', 'Política de Privacidade', { timeout: 60000 }).click()
    cy.location('pathname').should('eq', '/pt/privacidade')
    cy.contains('h1', 'Política de Privacidade').should('be.visible')
    cy.request({ url: '/pt/pagina-que-nao-existe', failOnStatusCode: false })
      .its('status')
      .should('eq', 404)
    cy.visit('/pt/pagina-que-nao-existe', { failOnStatusCode: false })
    cy.contains('404').should('be.visible')
    cy.contains('Página não encontrada.').should('be.visible')
  })

  it('4. no celular: menu do site, anúncio e painel com a navegação recolhida', () => {
    cy.viewport('iphone-x')
    cy.visit('/pt')
    waitForHydration('button[aria-label="Abrir menu"]')
    cy.get('button[aria-label="Abrir menu"]', { timeout: 60000 }).filter(':visible').click()
    cy.get('nav[aria-label="Menu principal"]')
      .filter(':visible')
      .within(() => {
        cy.contains(/Alugar/).should('be.visible')
        cy.contains(/Imobiliárias/).should('be.visible')
      })
    cy.get('button[aria-label="Fechar menu"]').click()
    cy.get('nav[aria-label="Menu principal"]').filter(':visible').should('not.exist')
    cy.visit(`/pt/imoveis/${propertyId}`)
    cy.contains('h1', title, { timeout: 60000 }).should('be.visible')
    expectCoverPhoto()
    // Nothing on the page may be wider than the phone screen.
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth, 'sem rolagem horizontal').to.be.at.most(375)
    })
    uiLogin(agency.email)
    cy.location('pathname').should('eq', '/pt/dashboard')
    cy.get('button[aria-label="Abrir navegação"]').filter(':visible').click()
    cy.get('nav[aria-label="Navegação principal"]')
      .filter(':visible')
      .contains('a', /^Meus Imóveis$/)
      .click()
    cy.location('pathname').should('eq', '/pt/dashboard/properties')
    cy.contains(title, { timeout: 60000 }).should('be.visible')
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth, 'sem rolagem horizontal').to.be.at.most(375)
    })
  })

  it('5. em inglês: anúncio, login e painel traduzidos', () => {
    cy.viewport(1440, 1000)
    cy.visit(`/en/properties/${propertyId}`)
    cy.contains('h1', title, { timeout: 60000 }).should('be.visible')
    cy.get('html').should('have.attr', 'lang', 'en-US')
    uiLogin(agency.email, undefined, 'en')
    cy.location('pathname').should('eq', '/en/dashboard')
    cy.get('nav[aria-label="Main navigation"]')
      .filter(':visible')
      .within(() => {
        cy.contains('a', /^My Properties$/).should('be.visible')
        cy.contains('a', /^Contracts$/).should('be.visible')
        cy.contains('a', /^Meus Imóveis$/).should('not.exist')
      })
    open('/en/dashboard/properties', '**/api/properties?*')
    cy.contains(title).should('be.visible')
  })
})
