import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { inspectionsContainer } from '@server/inspections/container'
import { requireInspectionActor } from '@server/inspections/require-inspection-actor'
import { inspectionPhotoParamsSchema } from '@server/inspections/schemas/inspection.schema'
import type { InspectionPhotoRouteContext } from '@server/inspections/types/route-context'
import { parseRouteParams, withErrorHandling } from '@server/shared/http'

export const DELETE = withErrorHandling(
  async (request: NextRequest, context: InspectionPhotoRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id, itemId, photoId } = await parseRouteParams(
      context.params,
      inspectionPhotoParamsSchema,
    )
    await inspectionsContainer.removeInspectionPhotoUseCase.execute(actor, {
      inspectionId: id,
      itemId,
      photoId,
    })
    return new NextResponse(null, { status: 204 })
  },
)
