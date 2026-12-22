export const REVIEW_SCORE_MIN = 1
export const REVIEW_SCORE_MAX = 5
export const REVIEW_COMMENT_MAX_LENGTH = 1000

export function reviewCommentLength(comment: string): number {
  return [...comment.trim()].length
}
