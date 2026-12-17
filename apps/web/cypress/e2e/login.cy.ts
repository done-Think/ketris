describe('Authentication', () => {
  let tenantId: string | null = null

  after(() => {
    if (tenantId) cy.task('cleanupAuthUser', tenantId)
  })

  it('shows the screen and validates the required fields', () => {
    cy.visit('/login')
    cy.contains('Entrar na sua conta')
    cy.contains('button', 'Entrar').click()
    cy.contains('Informe seu e-mail')
    cy.contains('Informe sua senha')
  })

  it('delivers global security headers and preserves the face-check camera exception', () => {
    cy.request('/pt/login').then(({ status, headers }) => {
      expect(status).to.eq(200)
      expect(headers['content-security-policy']).to.eq("frame-ancestors 'none'")
      expect(headers['x-frame-options']).to.eq('DENY')
      expect(headers['x-content-type-options']).to.eq('nosniff')
      expect(headers['referrer-policy']).to.eq('strict-origin-when-cross-origin')
      expect(headers['permissions-policy']).to.contain('camera=()')
      expect(headers['strict-transport-security']).to.eq('max-age=31536000')
      expect(headers['content-security-policy-report-only']).to.match(
        /script-src 'self' 'nonce-[^']+'/,
      )
      expect(headers['content-security-policy-report-only']).not.to.contain("'unsafe-eval'")
    })
    cy.request({ url: '/pt-BR/login', followRedirect: false }).then(({ headers }) => {
      expect(headers['x-frame-options']).to.eq('DENY')
      expect(headers['x-content-type-options']).to.eq('nosniff')
      expect(headers['content-security-policy-report-only']).to.contain('report-uri')
    })
    cy.request({
      url: '/pt/dashboard/face_check/my-verifications/test',
      followRedirect: false,
      failOnStatusCode: false,
    }).then(({ headers }) => {
      expect(headers['permissions-policy']).to.eq('camera=(self), microphone=()')
      expect(headers['referrer-policy']).to.eq('no-referrer')
    })
    cy.request({ url: `/pt/face_check/verify/${'a'.repeat(64)}`, failOnStatusCode: false }).then(
      ({ headers }) => {
        expect(headers['permissions-policy']).to.eq('camera=(self), microphone=()')
        expect(headers['referrer-policy']).to.eq('no-referrer')
        expect(headers['x-robots-tag']).to.eq('noindex, nofollow')
        expect(headers['content-security-policy']).to.eq("frame-ancestors 'none'")
      },
    )
  })

  it('renders Next.js scripts and Emotion styles with matching nonces', () => {
    cy.request('/pt/login').then(({ body, headers }) => {
      const policy = String(headers['content-security-policy-report-only'])
      const nonce = /'nonce-([^']+)'/.exec(policy)?.[1]
      expect(nonce).to.be.a('string').and.not.eq('')
      const html = new DOMParser().parseFromString(body, 'text/html')
      const scripts = Array.from(html.querySelectorAll('script')).filter(
        (script) => script.src.includes('/_next/') || script.textContent?.includes('self.__next'),
      )
      expect(scripts.length).to.be.greaterThan(0)
      scripts.forEach((script) => expect(script.nonce).to.eq(nonce))
      const styles = Array.from(html.querySelectorAll<HTMLStyleElement>('style[data-emotion]'))
      expect(styles.length).to.be.greaterThan(0)
      styles.forEach((style) => expect(style.nonce).to.eq(nonce))
    })
    cy.visit('/pt/login')
    cy.document().then((document) => {
      const scripts = Array.from(document.querySelectorAll('script')).filter(
        (script) => script.src.includes('/_next/') || script.textContent?.includes('self.__next'),
      )
      expect(scripts.length).to.be.greaterThan(0)
      const nonce = scripts[0].nonce
      expect(nonce).not.to.eq('')
      scripts.forEach((script) => expect(script.nonce).to.eq(nonce))
      const styles = Array.from(document.querySelectorAll<HTMLStyleElement>('style[data-emotion]'))
      expect(styles.length).to.be.greaterThan(0)
      styles.forEach((style) => expect(style.nonce).to.eq(nonce))
    })
  })

  it('accepts browser reports without an API client version header', () => {
    cy.request({
      method: 'POST',
      url: '/api/security/csp-report',
      headers: { 'Content-Type': 'application/csp-report' },
      body: { 'csp-report': {} },
    })
      .its('status')
      .should('eq', 204)
  })

  const databaseTest =
    Cypress.expose('DATABASE_AVAILABLE') || Cypress.expose('AUTH_MAILBOX_ENABLED') ? it : it.skip

  databaseTest('autentica com uma fixture isolada e mantém a sessão no dashboard', () => {
    const suffix = Date.now() + '-' + Math.floor(Math.random() * 10000)
    const email = `login-ui-${suffix}@example.test`
    const password = 'local-login-fixture-123'
    cy.task<string>('seedAuthUser', { email, password, tenantSlug: `e2e-login-ui-${suffix}` }).then(
      (id) => {
        tenantId = id
      },
    )
    cy.visit('/pt/login')
    cy.get('input[name="email"]').type(email)
    cy.get('input[name="password"]').type(password, { log: false })
    cy.contains('button', 'Entrar').click()
    cy.location('pathname').should('eq', '/pt/dashboard')
    cy.get('main').should('be.visible')
    cy.request('/api/auth/session').then(({ body }) => {
      expect(body.tenantId).to.eq(tenantId)
      expect(body.role).to.eq('OWNER')
      expect(body.user.email).to.eq(email)
    })
  })
})
