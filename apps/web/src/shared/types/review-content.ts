export type ReviewContentSubject = 'comment' | 'reply'

export type ReviewModerationNotice = 'pending' | 'commentHidden' | 'locked'

export type ReviewPendingModerationAlertProps = {
  notice?: ReviewModerationNotice
}

export type ReviewContentFlagsAlertProps = {
  text: string | null | undefined
  subject: ReviewContentSubject
}
