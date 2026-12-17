describe('Platform: platform admin and agency owner sessions never mix (UI)', () => {
  const tenantSlug = `e2e-session-isolation-${Date.now()}`
  const tenantAdminEmail = `e2e-session-isolation-tenant-admin-${Date.now()}@ketris.dev`
  const tenantAdminPassword = 'senha-correta-123'
  const platformAdminEmail = `e2e-session-isolation-platform-admin-${Date.now()}@ketris.dev`
  const platformAdminPassword = 'senha-correta-123'
  let tenantId: string
  let platformAdminId: string

  before(() => {
    cy.task('seedAuthUser', {
      email: tenantAdminEmail,
      password: tenantAdminPassword,
      tenantSlug,
    }).then((id) => {
      tenantId = id as string
    })
    cy.task('seedPlatformAdmin', {
      email: platformAdminEmail,
      password: platformAdminPassword,
    }).then((id) => {
      platformAdminId = id as string
    })
  })

  after(() => {
    cy.task('cleanupAuthUser', tenantId)
    cy.task('cleanupPlatformAdmin', platformAdminId)
  })

  it('an agency owner session cannot access /platform', () => {
    cy.visit('/pt/login')
    cy.get('input[name="email"]').type(tenantAdminEmail)
    cy.get('input[name="password"]').type(tenantAdminPassword)
    cy.get('button[type="submit"]').click()
    cy.location('pathname').should('eq', '/pt/dashboard')

    cy.visit('/pt/platform')
    cy.location('pathname').should('eq', '/pt/platform/login')
  })
})
