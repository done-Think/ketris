describe('Login (API)', () => {
  const tenantSlug = `e2e-tenant-${Date.now()}`
  const email = `e2e-login-${Date.now()}@ketris.dev`
  const password = 'senha-correta-123'
  let tenantId: string

  before(() => {
    cy.task('seedAuthUser', { email, password, tenantSlug }).then((id) => {
      tenantId = id as string
    })
  })

  after(() => {
    cy.task('cleanupAuthUser', tenantId)
  })

  it('authenticates with valid credentials and returns user + access token + refresh token', () => {
    cy.request('POST', '/api/auth/login', { email, password }).then((response) => {
      expect(response.status).to.eq(200)
      expect(response.body.user.email).to.eq(email)
      expect(response.body.user).to.not.have.property('passwordHash')
      expect(response.body.accessToken).to.be.a('string')
      expect(response.body.refreshToken).to.be.a('string')
    })
  })

  it('returns 401 for a wrong password (generic message, anti-enumeration)', () => {
    cy.request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email, password: 'senha-errada' },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(401)
      expect(response.body.error.code).to.eq('INVALID_CREDENTIALS')
    })
  })

  it('returns 401 for an unknown e-mail (same generic message)', () => {
    cy.request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email: 'nao-existe@ketris.dev', password },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(401)
      expect(response.body.error.code).to.eq('INVALID_CREDENTIALS')
    })
  })

  it('returns 400 when the body fails Zod validation', () => {
    cy.request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email: 'nao-e-email', password: '' },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(400)
      expect(response.body.error.code).to.eq('VALIDATION_ERROR')
    })
  })

  it('publishes the endpoint contract in /api/docs/openapi.json', () => {
    cy.request('/api/docs/openapi.json').then((response) => {
      expect(response.status).to.eq(200)
      expect(response.body.paths).to.have.property('/auth/login')
    })
  })
})
