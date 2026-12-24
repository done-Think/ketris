export interface ReviewInvitationRouteContext {
  params: Promise<{ token: string }>
}

export interface ReviewIdRouteContext {
  params: Promise<{ id: string }>
}

export interface ReviewModerationRouteContext {
  params: Promise<{ reviewId: string }>
}
