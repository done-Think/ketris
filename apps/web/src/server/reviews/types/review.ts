export type ReviewCriterion = 'QUALITY' | 'DEADLINE' | 'PRICE' | 'SERVICE' | 'RESOLUTION'

export interface ReviewScoreInput {
  criterion: ReviewCriterion
  score: number
}
