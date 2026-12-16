describe('Create user (API)', () => {
  const tenantSlug = `e2e-tenant-${Date.now()}`
  const adminEmail = `e2e-admin-${Date.now()}@ketris.dev`
  const adminPassword = 'senha-correta-123'
  const agentEmail = `e2e-agent-${Date.now()}@ketris.dev`
  const agentPassword = 'senha-correta-123'
  let tenantId: string
  let adminToken: string
  let agentToken: string

  before(() => {
    cy.task('seedAuthUser', { email: adminEmail, password: adminPassword, tenantSlug })
      .then((id) => {
        tenantId = id as string
        return cy.task('seedUserInTenant', {
          tenantId,
          email: agentEmail,
          password: agentPassword,
          role: 'AGENT',
        })
      })
      .then(() =>
        cy.request('POST', '/api/auth/login', { email: adminEmail, password: adminPassword }),
      )
      .then((response) => {
        adminToken = response.body.accessToken
        return cy.request('POST', '/api/auth/login', {
          email: agentEmail,
          password: agentPassword,
        })
      })
      .then((response) => {
        agentToken = response.body.accessToken
      })
  })

  after(() => {
    cy.task('cleanupAuthUser', tenantId)
  })

  it('creates a user (AGENT role by default) when the actor is OWNER', () => {
    const email = `e2e-novo-${Date.now()}@ketris.dev`

    cy.request({
      method: 'POST',
      url: '/api/auth/users',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { name: 'Novo Agente E2E', email, password: 'senha-longa-123' },
    }).then((response) => {
      expect(response.status).to.eq(201)
      expect(response.body.user.email).to.eq(email)
      expect(response.body.user.tenantId).to.eq(tenantId)
      expect(response.body.user.role).to.eq('AGENT')
      expect(response.body.user).to.not.have.property('passwordHash')
    })
  })

  it('returns 401 without an access token', () => {
    cy.request({
      method: 'POST',
      url: '/api/auth/users',
      body: { name: 'X', email: `x-${Date.now()}@ketris.dev`, password: 'senha-longa-123' },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(401)
      expect(response.body.error.code).to.eq('UNAUTHORIZED')
    })
  })

  it('returns 403 when the authenticated actor is not OWNER', () => {
    cy.request({
      method: 'POST',
      url: '/api/auth/users',
      headers: { Authorization: `Bearer ${agentToken}` },
      body: { name: 'X', email: `x-${Date.now()}@ketris.dev`, password: 'senha-longa-123' },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(403)
      expect(response.body.error.code).to.eq('FORBIDDEN')
    })
  })

  it('returns 409 when the e-mail already exists in the tenant', () => {
    cy.request({
      method: 'POST',
      url: '/api/auth/users',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { name: 'Duplicado', email: adminEmail, password: 'senha-longa-123' },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(409)
      expect(response.body.error.code).to.eq('EMAIL_ALREADY_IN_USE')
    })
  })

  it('returns 400 when trying to create with role ADMIN: this endpoint never creates administrators', () => {
    cy.request({
      method: 'POST',
      url: '/api/auth/users',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Tentativa',
        email: `tentativa-${Date.now()}@ketris.dev`,
        password: 'senha-longa-123',
        role: 'ADMIN',
      },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(400)
      expect(response.body.error.code).to.eq('VALIDATION_ERROR')
    })
  })

  it('publishes the endpoint contract in /api/docs/openapi.json, but never /auth/admins', () => {
    cy.request('/api/docs/openapi.json').then((response) => {
      expect(response.status).to.eq(200)
      expect(response.body.paths).to.have.property('/auth/users')
      expect(response.body.paths).to.not.have.property('/auth/admins')
    })
  })
})
