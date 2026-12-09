import type { MaintenanceActionInput } from '../../types/use-case-inputs'
import type { MaintenanceEvents } from '../ports/maintenance-events.port'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import { publicTicket } from '../present-maintenance-ticket'
import { actOnTicket } from '../workflow'

export class ActOnMaintenanceTicketUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly events?: MaintenanceEvents,
  ) {}

  async execute(input: MaintenanceActionInput) {
    const ticket = await actOnTicket(this.repository, input, input.ticketId, input.action)
    if (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED')
      await this.events?.completed(ticket.id, input.actorId)
    else await this.events?.updated(ticket.id, input.actorId)
    return publicTicket(ticket, input)
  }
}
