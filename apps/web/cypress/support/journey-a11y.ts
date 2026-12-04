import axe from 'axe-core'

// Automatic accessibility check (axe-core) of the page as it is on screen: WCAG 2.1 A and AA rules,
// which cover contrast, names of buttons, links and fields, document language, headings and ARIA.

export type A11yViolation = {
  page: string
  rule: string
  impact: string
  help: string
  count: number
  targets: string[]
  // Up to three examples: the element and, for contrast, its colours and ratio.
  samples: string[]
}

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

export function checkAccessibility(page: string): Cypress.Chainable<A11yViolation[]> {
  return cy.window({ log: false }).then((win) => {
    const target = win as Cypress.AUTWindow & { axe?: typeof axe }
    // Load axe with a module object of its own, so the page's module globals stay out of the way.
    if (!target.axe)
      target.eval(`(function (module, exports, define) {
${axe.source}
window.axe = window.axe || module.exports
}).call(window, { exports: {} }, {}, undefined)`)
    return cy
      .wrap(target.axe!.run(target.document, { runOnly: { type: 'tag', values: wcagTags } }), {
        log: false,
        timeout: 60000,
      })
      .then((result) =>
        (result as axe.AxeResults).violations.map((violation) => ({
          page,
          rule: violation.id,
          impact: violation.impact ?? 'unknown',
          help: violation.help,
          count: violation.nodes.length,
          targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
          samples: violation.nodes.slice(0, 3).map((node) => {
            const data = node.any[0]?.data as
              { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined
            const colors = data?.fgColor
              ? ` ${data.fgColor} sobre ${data.bgColor} = ${data.contrastRatio}:1`
              : ''
            return `${node.html.slice(0, 400)}${colors}`
          }),
        })),
      )
  })
}

export function describeViolations(violations: A11yViolation[]) {
  return violations
    .map(
      (violation) =>
        `${violation.page} — ${violation.rule} (${violation.impact}, ${violation.count}×): ${violation.help} → ${violation.targets.join(' | ')}`,
    )
    .join('\n')
}
