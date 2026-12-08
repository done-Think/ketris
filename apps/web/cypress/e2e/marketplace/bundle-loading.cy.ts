function mapStylesLoaded(document: Document) {
  return Array.from(document.styleSheets).some((sheet) => {
    if (sheet.href && new URL(sheet.href).origin !== document.location.origin) return false
    return Array.from(sheet.cssRules).some((rule) => rule.cssText.includes('.maplibregl-'))
  })
}

describe('Marketplace map loading', () => {
  it('keeps MapLibre styles out of the login page', () => {
    cy.visit('/pt/login')
    cy.contains('Entrar na sua conta').should('be.visible')
    cy.get('input[type="email"]').type('bundle@example.test')
    cy.document().should((document) => {
      expect(mapStylesLoaded(document)).to.eq(false)
    })
  })

  it('loads the search map and its styles only when the desktop panel becomes visible', () => {
    cy.viewport(390, 844)
    cy.intercept('GET', '**/api/marketplace/properties*', {
      properties: [],
      totalCount: 0,
      page: 1,
      pageSize: 12,
    }).as('properties')
    cy.intercept('GET', 'https://basemaps.cartocdn.com/**', {
      version: 8,
      sources: {},
      layers: [],
    })
    cy.visit('/pt/imoveis?city=Campinas')
    cy.wait('@properties')
    cy.get('.maplibregl-map').should('not.exist')
    cy.document().should((document) => {
      expect(mapStylesLoaded(document)).to.eq(false)
    })

    cy.viewport(1440, 900)
    cy.get('.maplibregl-map', { timeout: 20000 }).should('be.visible')
    cy.document().should((document) => {
      expect(mapStylesLoaded(document)).to.eq(true)
    })
  })
})
