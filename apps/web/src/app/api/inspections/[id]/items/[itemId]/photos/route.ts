import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { inspectionsContainer } from '@server/inspections/container'
import { requireInspectionActor } from '@server/inspections/require-inspection-actor'
import { inspectionItemParamsSchema } from '@server/inspections/schemas/inspection.schema'
import type { InspectionItemRouteContext } from '@server/inspections/types/route-context'
import {
  parseRouteParams,
  parseUploadedFile,
  readImageUploadForm,
  withErrorHandling,
} from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: InspectionItemRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id, itemId } = await parseRouteParams(context.params, inspectionItemParamsSchema)
    const file = parseUploadedFile(await readImageUploadForm(request))
    const photo = await inspectionsContainer.addInspectionPhotoUseCase.execute(actor, {
      inspectionId: id,
      itemId,
      filename: file.name,
      contentType: file.type,
      body: Buffer.from(await file.arrayBuffer()),
    })
    return NextResponse.json(
      { id: photo.id, contentType: photo.contentType, sizeBytes: photo.sizeBytes, url: null },
      { status: 201 },
    )
  },
)
