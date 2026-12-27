export interface ReviewInvitationNotifier {
  invited(invitationId: string, token: string): Promise<void>
}
