import { waitForHydration } from '../../support/hydration'
import { randomCnpj } from '../../support/journey-data'
import {
  apiLogin,
  dialog,
  enterCode,
  journeyPassword,
  newRun,
  open,
  registerAgency,
  snackbar,
  uiLogin,
  type RegisteredAgency,
} from '../../support/journey-ui'
import type { AuthTestEmail } from '../../types/auth-mailbox'

// Account screens used by every profile: the profile page (personal data, photo, password and
// email change) and password recovery for a single account, all through the real API.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

describeIsolated('Telas da conta — perfil, senha, e-mail e recuperação', () => {
  const run = newRun()
  let agency: RegisteredAgency
  let password = journeyPassword
  let email = ''

  before(() => {
    registerAgency(run, 'Perfil').then((created) => {
      agency = created
      email = created.email
    })
  })
  after(() => {
    if (agency) cy.task('cleanupJourney', [agency.tenantId], { log: false })
  })
  beforeEach(() => {
    cy.viewport(1440, 1000)
  })

  function openProfile() {
    open('/pt/dashboard/profile', '**/api/auth/users/*')
    cy.contains('h4', 'Perfil').should('be.visible')
  }

  it('1. recusa dados inválidos e salva nome, telefone, CNPJ e foto', () => {
    uiLogin(email, password)
    openProfile()
    cy.get('input[name="name"]').clear()
    cy.get('input[name="cnpj"]').clear().type('11111111111111')
    cy.contains('button', 'Salvar alterações').click()
    cy.contains('Informe seu nome.').should('be.visible')
    cy.contains('Informe um CNPJ válido.').should('be.visible')

    const cnpj = randomCnpj()
    cy.get('input[name="name"]').type('Gestora Perfil Renomeada')
    cy.get('input[name="phone"]').clear().type('11977776666')
    cy.get('input[name="cnpj"]').clear().type(cnpj)
    cy.get('input[type="file"][accept*="image/jpeg"]').selectFile(
      'cypress/fixtures/journey-photo.jpg',
      { force: true },
    )
    cy.intercept('PATCH', '**/api/auth/users/*').as('saveProfile')
    cy.contains('button', 'Salvar alterações').click()
    cy.wait('@saveProfile').its('response.statusCode').should('eq', 200)
    snackbar('Perfil atualizado com sucesso.').should('be.visible')

    // Depois de recarregar, o que foi salvo volta do servidor.
    openProfile()
    cy.get('input[name="name"]').should('have.value', 'Gestora Perfil Renomeada')
    cy.get('input[name="phone"]').should('have.value', '(11) 97777-6666')
    cy.get('input[name="cnpj"]').should(
      'have.value',
      cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'),
    )
    cy.get('img[alt="Gestora Perfil Renomeada"]').should('be.visible')
  })

  it('2. troca a senha só com a senha atual correta e entra com a nova', () => {
    const newPassword = 'nova-senha-perfil-e2e-456'
    uiLogin(email, password)
    openProfile()
    cy.get('input[name="currentPassword"]').type('senha-errada-123', { log: false })
    cy.get('input[name="password"]').type(newPassword, { log: false })
    cy.get('input[name="passwordConfirmation"]').type('outra-senha-789', { log: false })
    cy.contains('button', 'Alterar senha').click()
    cy.contains('As senhas não coincidem').should('be.visible')

    cy.get('input[name="passwordConfirmation"]').clear().type(newPassword, { log: false })
    cy.contains('button', 'Alterar senha').click()
    cy.contains('Senha atual incorreta.').should('be.visible')

    cy.get('input[name="currentPassword"]').clear().type(password, { log: false })
    cy.contains('button', 'Alterar senha').click()
    snackbar('Senha alterada com sucesso.').should('be.visible')
    cy.get('input[name="currentPassword"]').should('have.value', '')
    cy.then(() => {
      password = newPassword
    })
    cy.clearAllCookies()
    cy.then(() => uiLogin(email, password))
    cy.location('pathname').should('eq', '/pt/dashboard')
  })

  it('3. troca o e-mail com o código enviado ao novo endereço e pede login de novo', () => {
    const newEmail = `perfil-novo-${run}@journey.example.test`
    uiLogin(email, password)
    openProfile()
    cy.contains('button', 'Alterar e-mail').click()
    dialog().within(() => {
      cy.get('input[name="email"]').type('nao-e-um-email')
      cy.contains('button', 'Enviar código').click()
      cy.contains('Informe um e-mail válido.').should('be.visible')
      cy.get('input[name="email"]').clear().type(newEmail)
      cy.contains('button', 'Enviar código').click()
      cy.contains(newEmail).should('be.visible')
    })
    cy.task<AuthTestEmail>('readAuthEmail', newEmail, { log: false }).then(({ code }) => {
      // Um código errado não troca nada.
      enterCode(code === '000000' ? '111111' : '000000')
      dialog().contains('button', 'Confirmar e entrar novamente').click()
      dialog().contains('Código inválido ou expirado.').should('be.visible')
      enterCode(code)
    })
    dialog().contains('button', 'Confirmar e entrar novamente').click()
    cy.location('pathname', { timeout: 30000 }).should('eq', '/pt/login')
    cy.then(() => {
      email = newEmail
    })
    cy.then(() => uiLogin(email, password))
    cy.location('pathname').should('eq', '/pt/dashboard')
    openProfile()
    cy.get('input[name="email"]').should('have.value', newEmail)
  })

  it('4. recupera a senha pelo código do e-mail e entra pela tela de login', () => {
    const recovered = 'senha-recuperada-e2e-789'
    cy.visit('/pt/login')
    waitForHydration('input[name="email"]')
    cy.contains('a', /esqueci|esqueceu/i).click()
    cy.location('pathname').should('eq', '/pt/forgot-password')
    cy.get('input[name="email"]').type('invalido').should('have.value', 'invalido')
    cy.contains('button', 'Enviar código').click()
    cy.contains('Informe um e-mail válido').should('be.visible')
    cy.get('input[name="email"]').clear().type(email)
    cy.contains('button', 'Enviar código').click()
    cy.contains('Verifique seu e-mail').should('be.visible')
    cy.task<AuthTestEmail>('readAuthEmail', email, { log: false }).then(({ code }) =>
      enterCode(code),
    )
    // Uma conta só: vai direto para a nova senha, sem escolher conta.
    cy.contains('Crie uma nova senha').should('be.visible')
    cy.get('input[name="password"]').type(recovered, { log: false })
    cy.get('input[name="passwordConfirmation"]').type('nao-confere-000', { log: false })
    cy.contains('button', 'Redefinir senha').click()
    cy.contains('As senhas não coincidem').should('be.visible')
    cy.get('input[name="passwordConfirmation"]').clear().type(recovered, { log: false })
    cy.contains('button', 'Redefinir senha').click()
    cy.contains('Senha redefinida!').should('be.visible')
    cy.contains('Voltar ao login').click()
    cy.location('pathname').should('eq', '/pt/login')
    cy.then(() => uiLogin(email, recovered))
    cy.location('pathname').should('eq', '/pt/dashboard')
    // A senha anterior deixou de valer.
    cy.request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email, password },
      failOnStatusCode: false,
      log: false,
    })
      .its('status')
      .should('eq', 401)
    cy.then(() => apiLogin(email, recovered))
  })
})
