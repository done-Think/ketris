// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { testsPassedOnRetry } from '../../../../../cypress/support/retried-tests'

const attempts = (...states: string[]) => states.map((state) => ({ state }))

describe('testsPassedOnRetry', () => {
  it('lists only the tests that passed after a failed attempt', () => {
    const retried = testsPassedOnRetry({
      runs: [
        {
          spec: { relative: 'cypress/e2e/auth/login.cy.ts' },
          tests: [
            { title: ['Login', 'signs in'], state: 'passed', attempts: attempts('passed') },
            {
              title: ['Login', 'shows the dashboard'],
              state: 'passed',
              attempts: attempts('failed', 'passed'),
            },
            {
              title: ['Login', 'logs out'],
              state: 'failed',
              attempts: attempts('failed', 'failed', 'failed'),
            },
          ],
        },
        {
          spec: { relative: 'cypress/e2e/crm/leads.cy.ts' },
          tests: [
            {
              title: ['Leads', 'creates a lead'],
              state: 'passed',
              attempts: attempts('failed', 'failed', 'passed'),
            },
          ],
        },
      ],
    })

    expect(retried).toEqual([
      'cypress/e2e/auth/login.cy.ts > Login > shows the dashboard',
      'cypress/e2e/crm/leads.cy.ts > Leads > creates a lead',
    ])
  })

  it('returns nothing when the run did not start', () => {
    expect(testsPassedOnRetry({})).toEqual([])
  })
})
