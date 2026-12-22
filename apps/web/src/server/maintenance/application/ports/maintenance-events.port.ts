export interface MaintenanceEvents {
  opened(ticketId: string, actorId: string): Promise<void>
  updated(ticketId: string, actorId: string): Promise<void>
  completed(ticketId: string, actorId: string): Promise<void>
  providerRatedLow(providerId: string, lowRatings: number): Promise<void>
}
