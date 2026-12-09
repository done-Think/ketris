import auth from '../../../src/i18n/messages/pt-BR/auth.json'

const clientIpHeader = 'x-ketris-e2e-client-ip'
const authLimit = 10
const inquiryLimit = 5

function randomClientIp() {
  const part = () => Math.floor(Math.random() * 254) + 1
  return `10.${part()}.${part()}.${part()}`
}

function wrongLogin(ip: string) {
  return cy.request({
    method: 'POST',
    url: '/api/auth/login',
    headers: { [clientIpHeader]: ip },
    body: { email: 'rate-limit@e2e.example.test', password: 'wrong-password-123', locale: 'pt' },
    failOnStatusCode: false,
  })
}

function inquiry(ip: string) {
  return cy.request({
    method: 'POST',
    url: '/api/marketplace/properties/rate-limit-e2e/inquiries',
    headers: { [clientIpHeader]: ip },
    body: { leadName: 'Rate limit E2E', leadEmail: 'rate-limit@e2e.example.test' },
    failOnStatusCode: false,
  })
}

describe('Rate limits with the default configuration', () => {
  it('runs against a server with the default limits', () => {
    wrongLogin(randomClientIp()).then(({ headers }) => {
      expect(
        Number(headers['ratelimit-limit']),
        'server started with the default limits (node scripts/run-local-e2e.mjs)',
      ).to.eq(authLimit)
    })
  })

  it('blocks login after the auth limit and tells when to retry', () => {
    const ip = randomClientIp()
    for (let attempt = 1; attempt <= authLimit; attempt++)
      wrongLogin(ip).then(({ status, headers }) => {
        expect(status).not.to.eq(429)
        expect(Number(headers['ratelimit-remaining'])).to.eq(authLimit - attempt)
      })
    wrongLogin(ip).then(({ status, body, headers }) => {
      expect(status).to.eq(429)
      expect(body.error.code).to.eq('RATE_LIMIT_EXCEEDED')
      expect(Number(headers['retry-after'])).to.be.greaterThan(0)
      expect(headers['ratelimit-remaining']).to.eq('0')
    })
    wrongLogin(randomClientIp()).its('status').should('not.eq', 429)
  })

  it('shows the rate limit message on the login screen', () => {
    const ip = randomClientIp()
    for (let attempt = 1; attempt <= authLimit; attempt++) wrongLogin(ip)
    cy.intercept({ pathname: /^\/api\// }, (request) => {
      request.headers[clientIpHeader] = ip
    })
    cy.intercept({ method: 'POST', pathname: '/api/auth/login' }).as('login')
    cy.visit('/login')
    cy.get('input[name="email"]').type('rate-limit@e2e.example.test')
    cy.get('input[name="password"]').type('wrong-password-123', { log: false })
    cy.contains('button', 'Entrar').click()
    cy.wait('@login').its('response.statusCode').should('eq', 429)
    cy.contains(auth.login.rateLimited).should('be.visible')
  })

  it('blocks marketplace inquiries after their own limit', () => {
    const ip = randomClientIp()
    for (let attempt = 1; attempt <= inquiryLimit; attempt++)
      inquiry(ip).its('status').should('not.eq', 429)
    inquiry(ip).then(({ status, body, headers }) => {
      expect(status).to.eq(429)
      expect(body.error.code).to.eq('RATE_LIMIT_EXCEEDED')
      expect(headers['ratelimit-limit']).to.eq(String(inquiryLimit))
    })
    wrongLogin(ip).its('status').should('not.eq', 429)
  })
})
