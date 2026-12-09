export interface RetriedTestsRun {
  spec: { relative: string }
  tests: { title: string[]; state: string; attempts: { state: string }[] }[]
}

export interface RetriedTestsResults {
  runs?: RetriedTestsRun[]
}
