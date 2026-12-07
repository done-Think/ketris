import { waitForHydration } from '../../support/hydration'
import { randomCpf } from '../../support/journey-data'
import { seedActiveLease, type ActiveLease } from '../../support/journey-seed'
import {
  dialog,
  enterCode,
  journeyPassword,
  newRun,
  open,
  typeUntilKept,
  uiLogin,
} from '../../support/journey-ui'
import type { AuthTestEmail } from '../../types/auth-mailbox'

// The same active lease seen by each kind of account: what the menu offers, where the login
// lands, which screens are blocked and which data each person reaches.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

const allMenuItems = [
  'Dashboard',
  'Pipeline',
  'Contatos',
  'Leads',
  'Equipe',
  'Meus Imóveis',
  'Contratos',
  'Meu aluguel',
  'Perfil Público',
  'Perfil da Imobiliária',
  'Agenda',
  'Chamados',
  'Financeiro',
  'Cobranças',
]

// The shell renders the menu twice (desktop sidebar and mobile drawer); use the visible one.
function menu() {
  return cy
    .get('nav[aria-label="Navegação principal"]', { timeout: 60000 })
    .filter(':visible')
    .first()
}

function expectMenu(expected: string[]) {
  menu().within(() => {
    for (const label of allMenuItems) {
      if (expected.includes(label)) cy.contains('a', new RegExp(`^${label}$`)).should('exist')
      else cy.contains('a', new RegExp(`^${label}$`)).should('not.exist')
    }
  })
}

function expectBlocked(path: string, home: string) {
  cy.visit(path, { failOnStatusCode: false })
  // Either the route does not exist for this profile (404) or the shell sends the person home.
  cy.get('body', { timeout: 60000 }).should(($body) => {
    const pathname = $body[0].ownerDocument.location.pathname
    const notFound = pathname === path && $body.find('h2:contains("404")').length > 0
    expect(notFound || pathname === home, `${path} bloqueada (agora em ${pathname})`).to.eq(true)
  })
}

function registerThroughScreens(
  profile: 'broker' | 'owner' | 'renter',
  email: string,
  cpf = randomCpf(),
) {
  cy.intercept('POST', '**/api/register').as('register')
  cy.visit(`/pt/register/details?profile=${profile}`)
  waitForHydration('input[name="fullName"]')
  const names = { broker: 'Corretor Autônomo', owner: 'Dona Imóvel', renter: 'Inquilino Jornada' }
  typeUntilKept('input[name="fullName"]', names[profile])
  typeUntilKept('input[name="email"]', email)
  // Phones are unique per account, and every renter shares the same system tenant.
  cy.get('input[name="phone"]').type(`119${Math.floor(10000000 + Math.random() * 89999999)}`)
  if (profile === 'broker') {
    cy.get('input[name="document"]').type(randomCpf())
    cy.get('input[name="creci"]').type(`${Math.floor(100000 + Math.random() * 899999)}-F`)
  } else cy.get('input[name="cpf"]').type(cpf)
  cy.get('input[name="password"]').type(journeyPassword, { log: false })
  cy.get('input[name="passwordConfirmation"]').type(journeyPassword, { log: false })
  cy.get('input[name="acceptTerms"]').check()
  cy.contains('button', 'Criar conta').click()
  return cy.wait('@register').then(({ response }) => {
    expect(response?.statusCode, JSON.stringify(response?.body)).to.eq(201)
    cy.task<AuthTestEmail>('readAuthEmail', email, { log: false }).then(({ code }) =>
      enterCode(code),
    )
    cy.contains('button', /^Confirmar$/).click()
    return cy.wrap(response?.body.tenantId as string, { log: false })
  })
}

describeIsolated('Telas por perfil — cada pessoa vê só o que é dela', () => {
  const run = newRun()
  const independentOwnerEmail = `independente-${run}@journey.example.test`
  let lease: ActiveLease
  const tenants: string[] = []

  before(() => {
    seedActiveLease(run, 'Perfis', { landlordEmail: independentOwnerEmail }).then((created) => {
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

  it('1. gestora da imobiliária: menu completo de gestão', () => {
    uiLogin(lease.agency.email)
    cy.location('pathname').should('eq', '/pt/dashboard')
    expectMenu([
      'Dashboard',
      'Pipeline',
      'Contatos',
      'Leads',
      'Equipe',
      'Meus Imóveis',
      'Contratos',
      'Perfil da Imobiliária',
      'Agenda',
      'Chamados',
      'Financeiro',
      'Cobranças',
    ])
    expectBlocked('/pt/dashboard/public-profile', '/pt/dashboard')
  })

  it('2. corretor da equipe: vê o imóvel em que atua, sem equipe nem financeiro', () => {
    uiLogin(lease.broker.email)
    cy.location('pathname').should('eq', '/pt/dashboard')
    expectMenu([
      'Dashboard',
      'Pipeline',
      'Contatos',
      'Leads',
      'Meus Imóveis',
      'Contratos',
      'Perfil Público',
      'Agenda',
      'Chamados',
    ])
    menu()
      .contains('a', /^Meus Imóveis$/)
      .click()
    cy.contains(lease.propertyTitle, { timeout: 60000 }).should('be.visible')
    expectBlocked('/pt/dashboard/team', '/pt/dashboard')
    expectBlocked('/pt/dashboard/finance', '/pt/dashboard')
  })

  it('3. proprietária criada pela imobiliária confirma o e-mail no primeiro acesso', () => {
    uiLogin(lease.owner.email, journeyPassword, 'pt', { confirmEmail: true })
    cy.location('pathname').should('eq', '/pt/dashboard/properties')
    expectMenu(['Meus Imóveis', 'Contratos', 'Cobranças', 'Chamados', 'Agenda'])
    cy.contains(lease.propertyTitle, { timeout: 60000 }).should('be.visible')
  })

  it('4. proprietária vê contrato e cobrança do imóvel dela, sem telas de gestão', () => {
    uiLogin(lease.owner.email)
    cy.location('pathname').should('eq', '/pt/dashboard/properties')
    menu()
      .contains('a', /^Contratos$/)
      .click()
    cy.contains(lease.renter.name, { timeout: 60000 }).should('be.visible')
    menu()
      .contains('a', /^Cobranças$/)
      .click()
    cy.contains(/3\.000,00/, { timeout: 60000 }).should('be.visible')
    expectBlocked('/pt/dashboard/team', '/pt/dashboard/properties')
    expectBlocked('/pt/crm', '/pt/dashboard/properties')
  })

  it('5. proprietário independente se cadastra pela tela e a gestora o vincula como locador', () => {
    registerThroughScreens('owner', independentOwnerEmail).then((tenantId) =>
      tenants.push(tenantId),
    )
    cy.location('pathname', { timeout: 90000 }).should('match', /^\/pt\/dashboard/)
    expectMenu([
      'Meus Imóveis',
      'Pipeline',
      'Contatos',
      'Leads',
      'Contratos',
      'Agenda',
      'Chamados',
      'Cobranças',
    ])
    expectBlocked('/pt/dashboard/team', '/pt/dashboard/properties')
    cy.clearAllCookies()
    uiLogin(lease.agency.email)
    open(`/pt/dashboard/contracts/${lease.contractId}`, '**/api/contracts/*')
    cy.contains('button', 'Confirmar vínculo do locador').click()
    dialog().contains(independentOwnerEmail).should('be.visible')
    cy.intercept('POST', '**/api/contracts/*/parties/*/link-user').as('linkUser')
    dialog().contains('button', 'Confirmar vínculo do locador').click()
    cy.wait('@linkUser').its('response.statusCode').should('eq', 200)
    cy.contains('button', 'Confirmar vínculo do locador').should('not.exist')
    cy.clearAllCookies()
    uiLogin(independentOwnerEmail)
    menu()
      .contains('a', /^Contratos$/)
      .click()
    cy.contains(lease.renter.name, { timeout: 60000 }).should('be.visible')
  })

  it('6. inquilino se cadastra pela tela e a gestora vincula a conta ao contrato', () => {
    cy.task('ensureRenterSystemTenant', null, { log: false })
    // Renters live in a shared system tenant, so there is no tenant of their own to clean up.
    registerThroughScreens('renter', lease.renter.email, lease.renter.cpf)
    cy.location('pathname', { timeout: 90000 }).should('not.include', '/register')
    cy.clearAllCookies()
    uiLogin(lease.agency.email)
    open(`/pt/dashboard/contracts/${lease.contractId}`, '**/api/contracts/*')
    cy.contains('button', 'Confirmar vínculo do locatário').click()
    dialog().contains(lease.renter.email).should('be.visible')
    cy.intercept('POST', '**/api/contracts/*/parties/*/link-user').as('linkUser')
    dialog().contains('button', 'Confirmar vínculo do locatário').click()
    cy.wait('@linkUser').its('response.statusCode').should('eq', 200)
    cy.contains('button', 'Confirmar vínculo do locatário').should('not.exist')
  })

  it('7. inquilino: entra nas cobranças e vê o próprio aluguel', () => {
    uiLogin(lease.renter.email)
    cy.location('pathname').should('eq', '/pt/dashboard/finance/charges')
    cy.contains(/3\.000,00/, { timeout: 60000 }).should('be.visible')
    // The charges screen has a local-only preview mode that shows every menu item on the dev
    // server, so the menu is checked on the rental screen.
    open('/pt/dashboard/contracts', '**/api/contracts?*')
    cy.contains(lease.propertyTitle, { timeout: 60000 }).should('be.visible')
    expectMenu(['Meus Imóveis', 'Meu aluguel', 'Cobranças', 'Chamados', 'Agenda'])
    expectBlocked('/pt/dashboard/properties/new', '/pt/dashboard/finance/charges')
    expectBlocked('/pt/dashboard/team', '/pt/dashboard/finance/charges')
  })

  it('8. corretor autônomo: cadastro pela tela com CRECI e menu sem equipe', () => {
    const email = `autonomo-${run}@journey.example.test`
    registerThroughScreens('broker', email).then((tenantId) => tenants.push(tenantId))
    cy.location('pathname', { timeout: 90000 }).should('eq', '/pt/dashboard')
    expectMenu([
      'Dashboard',
      'Pipeline',
      'Contatos',
      'Leads',
      'Meus Imóveis',
      'Contratos',
      'Perfil Público',
      'Agenda',
      'Chamados',
      'Cobranças',
    ])
    expectBlocked('/pt/dashboard/team', '/pt/dashboard')
  })
})
