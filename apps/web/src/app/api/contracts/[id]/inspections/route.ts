import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { inspectionsContainer } from '@server/inspections/container'
import { presentInspectionOverview } from '@server/inspections/presenter'
import { requireInspectionActor } from '@server/inspections/require-inspection-actor'
import {
  contractIdParamsSchema,
  createInspectionRequestSchema,
} from '@server/inspections/schemas/inspection.schema'
import type { InspectionContractRouteContext } from '@server/inspections/types/route-context'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(
  async (request: NextRequest, context: InspectionContractRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id } = await parseRouteParams(context.params, contractIdParamsSchema)
    const overview = await inspectionsContainer.listContractInspectionsUseCase.execute(actor, id)
    const photoUrls = await inspectionsContainer.listInspectionPhotoUrlsUseCase.execute(
      overview.inspections,
    )
    return NextResponse.json(presentInspectionOverview(overview, photoUrls), {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  },
)

export const POST = withErrorHandling(
  async (request: NextRequest, context: InspectionContractRouteContext) => {
    const actor = await requireInspectionActor(request)
    const { id } = await parseRouteParams(context.params, contractIdParamsSchema)
    const body = await parseJsonBody(request, createInspectionRequestSchema)
    const inspection = await inspectionsContainer.createInspectionUseCase.execute(actor, {
      contractId: id,
      kind: body.kind,
      notes: body.notes ?? null,
    })
    return NextResponse.json({ id: inspection.id }, { status: 201 })
  },
)
