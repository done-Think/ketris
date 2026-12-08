// React marks every node it has hydrated with its props key; before that, clicks and typing on
// server-rendered markup are lost. Waiting for the key on the element the test uses next replaces
// waiting for a request that only happened to run after hydration.
export function waitForHydration(selector: string) {
  cy.get(selector, { timeout: 60000 })
    .filter(':visible')
    .first()
    .should(($element) => {
      const hydrated = Object.keys($element[0]).some((key) => key.startsWith('__reactProps$'))
      expect(hydrated, `${selector} hydrated by React`).to.eq(true)
    })
}
