import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { inspectionsContainer } from '@server/inspections/container'
import { requireInspectionActor } from '@server/inspections/require-inspection-actor'
import {
  inspectionIdParamsSchema,
  inspectionItemRequestSchema,
} from '@server/inspections/schemas/inspection.schema'
import type { InspectionRouteContext } from '@server/inspections/types/route-context'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: InspectionRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id } = await parseRouteParams(context.params, inspectionIdParamsSchema)
    const body = await parseJsonBody(request, inspectionItemRequestSchema)
    const item = await inspectionsContainer.addInspectionItemUseCase.execute(actor, id, {
      room: body.room,
      name: body.name,
      condition: body.condition,
      notes: body.notes ?? null,
    })
    return NextResponse.json({ ...item, photos: [] }, { status: 201 })
  },
)
