import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { inspectionsContainer } from '@server/inspections/container'
import { requireInspectionActor } from '@server/inspections/require-inspection-actor'
import { inspectionIdParamsSchema } from '@server/inspections/schemas/inspection.schema'
import type { InspectionRouteContext } from '@server/inspections/types/route-context'
import { parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: InspectionRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id } = await parseRouteParams(context.params, inspectionIdParamsSchema)
    const result = await inspectionsContainer.completeInspectionUseCase.execute(actor, id)
    return NextResponse.json(result)
  },
)
