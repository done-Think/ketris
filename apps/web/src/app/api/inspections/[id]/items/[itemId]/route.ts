import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { inspectionsContainer } from '@server/inspections/container'
import { requireInspectionActor } from '@server/inspections/require-inspection-actor'
import {
  inspectionItemParamsSchema,
  inspectionItemRequestSchema,
} from '@server/inspections/schemas/inspection.schema'
import type { InspectionItemRouteContext } from '@server/inspections/types/route-context'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const PATCH = withErrorHandling(
  async (request: NextRequest, context: InspectionItemRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id, itemId } = await parseRouteParams(context.params, inspectionItemParamsSchema)
    const body = await parseJsonBody(request, inspectionItemRequestSchema)
    await inspectionsContainer.updateInspectionItemUseCase.execute(actor, {
      inspectionId: id,
      itemId,
      data: {
        room: body.room,
        name: body.name,
        condition: body.condition,
        notes: body.notes ?? null,
      },
    })
    return new NextResponse(null, { status: 204 })
  },
)

export const DELETE = withErrorHandling(
  async (request: NextRequest, context: InspectionItemRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id, itemId } = await parseRouteParams(context.params, inspectionItemParamsSchema)
    await inspectionsContainer.removeInspectionItemUseCase.execute(actor, {
      inspectionId: id,
      itemId,
    })
    return new NextResponse(null, { status: 204 })
  },
)
