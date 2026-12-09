import type { ResolveMaintenanceTicketInput } from '../../types/use-case-inputs'
import type { MaintenanceEvents } from '../ports/maintenance-events.port'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import { publicTicket } from '../present-maintenance-ticket'
import { actOnTicket } from '../workflow'

export class ResolveMaintenanceTicketUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly events?: MaintenanceEvents,
  ) {}
  async execute(input: ResolveMaintenanceTicketInput) {
    const ticket = await actOnTicket(this.repository, input, input.ticketId, {
      action: 'complete',
    })
    await this.events?.completed(ticket.id, input.actorId)
    return publicTicket(ticket, input)
  }
}
