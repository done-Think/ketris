import { API_CONTRACT_HEADER, API_CONTRACT_VERSION } from '../../src/shared/config/api-contract'
import type { AuthTestEmail } from '../types/auth-mailbox'
import { randomCnpj } from './journey-data'

// Shared steps for the journeys: real API calls for the setup and screen helpers that wait for
// hydration before interacting.

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export const journeyPassword = 'jornada-local-e2e-senha-123'

export function newRun() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function api<T = Record<string, unknown>>(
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
      // Write routes check the origin, as they do in the browser.
      headers: {
        Origin: Cypress.config('baseUrl') ?? '',
        [API_CONTRACT_HEADER]: String(API_CONTRACT_VERSION),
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

export function apiLogin(email: string, password = journeyPassword) {
  return api<{ accessToken: string; user: { id: string; tenantId: string } }>(
    'POST',
    '/auth/login',
    undefined,
    { email, password },
  )
}

export type RegisteredAgency = { tenantId: string; token: string; userId: string; email: string }

// Signs up an agency through the API and confirms its email, ready to log in.
export function registerAgency(
  run: string,
  label = 'Gestora',
): Cypress.Chainable<RegisteredAgency> {
  const email = `${label.toLowerCase()}-${run}@journey.example.test`
  return api<{ tenantId: string }>(
    'POST',
    '/register',
    undefined,
    {
      fullName: `${label} Jornada`,
      email,
      phone: '11988887777',
      password: journeyPassword,
      acceptTerms: true,
      locale: 'pt-BR',
      profile: 'agency',
      companyName: `Imobiliária ${label} ${run}`,
      cnpj: randomCnpj(),
    },
    201,
  ).then(({ tenantId }) =>
    cy
      .task<AuthTestEmail>('readAuthEmail', email, { log: false })
      .then(({ code }) =>
        api('POST', '/auth/email-verification-codes/verify', undefined, { email, tenantId, code }),
      )
      .then(() => apiLogin(email))
      .then(({ accessToken, user }) => ({ tenantId, token: accessToken, userId: user.id, email })),
  )
}

export function dialog() {
  return cy.get('[role="dialog"]').filter(':visible').last()
}

export function enterCode(code: string) {
  cy.get('input[autocomplete="one-time-code"]')
    .closest('[role="group"]')
    .find('input')
    .each(($input, index) => {
      cy.wrap($input, { log: false }).type(`{selectall}${code[index]}`, { log: false })
    })
}

// Types again when hydration wipes part of what was typed: the page can re-render the form after
// loading the session, and the field then keeps only the last characters.
export function typeUntilKept(selector: string, value: string, attempts = 4) {
  cy.get(selector).clear().type(value, { log: false })
  cy.get(selector).then(($input) => {
    if ($input.val() === value) return
    expect(attempts, `"${selector}" keeps what was typed`).to.be.greaterThan(1)
    cy.wait(500, { log: false })
    typeUntilKept(selector, value, attempts - 1)
  })
}

// Accounts created by someone else confirm their email with a code on the first login.
export function uiLogin(
  email: string,
  password = journeyPassword,
  locale = 'pt',
  { confirmEmail = false } = {},
) {
  cy.intercept('GET', '**/api/auth/session').as('loginSession')
  cy.visit(`/${locale}/login`)
  cy.wait('@loginSession')
  typeUntilKept('input[name="email"]', email)
  typeUntilKept('input[name="password"]', password)
  cy.get('input[name="email"]').should('have.value', email)
  cy.get('button[type="submit"]').filter(':visible').first().click()
  if (confirmEmail) {
    cy.get('input[autocomplete="one-time-code"]', { timeout: 30000 }).should('be.visible')
    cy.contains('[role="alert"]', /^(Primeiro acesso|First access|Primer acceso):/).should(
      'be.visible',
    )
    cy.task<AuthTestEmail>('readAuthEmail', email, { log: false }).then(({ code }) =>
      enterCode(code),
    )
    cy.get('button[type="submit"]').filter(':visible').first().click()
  }
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}

// Opens the screen and only moves on after its first data request: the sign that React has taken
// over the page. Before that, clicks and typing are lost during hydration.
export function open(path: string, firstRequest: string) {
  cy.intercept('GET', firstRequest).as('screenData')
  cy.visit(path)
  cy.wait('@screenData', { timeout: 120000 })
}

export function snackbar(text: string | RegExp) {
  return cy.contains('#notistack-snackbar, [role="alert"]', text, { timeout: 20000 })
}
