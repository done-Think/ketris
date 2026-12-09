import type { RetriedTestsResults } from '../types/retried-tests'

export function testsPassedOnRetry(results: RetriedTestsResults) {
  return (results.runs ?? []).flatMap((run) =>
    run.tests
      .filter((test) => test.state === 'passed' && test.attempts.length > 1)
      .map((test) => `${run.spec.relative} > ${test.title.join(' > ')}`),
  )
}
