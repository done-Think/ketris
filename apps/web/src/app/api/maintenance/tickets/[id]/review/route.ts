import { maintenanceContainer } from '@server/maintenance/container'
import { requireMaintenanceActor } from '@server/maintenance/require-maintenance-actor'
import { maintenanceTicketReviewRequestSchema } from '@server/maintenance/schemas/maintenance-review.schema'
import { maintenanceTicketIdParamsSchema } from '@server/maintenance/schemas/maintenance-ticket.schema'
import type { MaintenanceTicketRouteContext } from '@server/maintenance/types/route-context'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

export const GET = withErrorHandling(
  async (request: NextRequest, context: MaintenanceTicketRouteContext) => {
    const actor = await requireMaintenanceActor(request)
    const { id } = await parseRouteParams(context.params, maintenanceTicketIdParamsSchema)
    const status = await maintenanceContainer.getMaintenanceTicketReviewUseCase.execute({
      ...actor,
      ticketId: id,
    })
    return NextResponse.json(status)
  },
)

export const POST = withErrorHandling(
  async (request: NextRequest, context: MaintenanceTicketRouteContext) => {
    const actor = await requireMaintenanceActor(request)
    const { id } = await parseRouteParams(context.params, maintenanceTicketIdParamsSchema)
    const body = await parseJsonBody(request, maintenanceTicketReviewRequestSchema)
    const review = await maintenanceContainer.rateMaintenanceTicketUseCase.execute({
      ...actor,
      ticketId: id,
      ...body,
    })
    return NextResponse.json({ review }, { status: 201 })
  },
)

export const PATCH = withErrorHandling(
  async (request: NextRequest, context: MaintenanceTicketRouteContext) => {
    const actor = await requireMaintenanceActor(request)
    const { id } = await parseRouteParams(context.params, maintenanceTicketIdParamsSchema)
    const body = await parseJsonBody(request, maintenanceTicketReviewRequestSchema)
    const review = await maintenanceContainer.updateMaintenanceTicketReviewUseCase.execute({
      ...actor,
      ticketId: id,
      ...body,
    })
    return NextResponse.json({ review })
  },
)
