import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { contractsContainer } from '@server/contracts/container'
import { contractIdParamsSchema } from '@server/contracts/schemas/contract.schema'
import { contractReviewRequestSchema } from '@server/contracts/schemas/contract-review.schema'
import type { ContractRouteContext } from '@server/contracts/types/route-context'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

async function contractActor(request: NextRequest, context: ContractRouteContext) {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const { id } = await parseRouteParams(context.params, contractIdParamsSchema)
  return {
    actorTenantId: actor.tenantId,
    actorId: actor.sub,
    actorRole: actor.role,
    contractId: id,
  }
}

export const GET = withErrorHandling(
  async (request: NextRequest, context: ContractRouteContext) => {
    const input = await contractActor(request, context)
    return NextResponse.json(await contractsContainer.getContractReviewUseCase.execute(input))
  },
)

export const POST = withErrorHandling(
  async (request: NextRequest, context: ContractRouteContext) => {
    const input = await contractActor(request, context)
    const body = await parseJsonBody(request, contractReviewRequestSchema)
    const review = await contractsContainer.rateContractUseCase.execute({ ...input, ...body })
    return NextResponse.json({ review }, { status: 201 })
  },
)

export const PATCH = withErrorHandling(
  async (request: NextRequest, context: ContractRouteContext) => {
    const input = await contractActor(request, context)
    const body = await parseJsonBody(request, contractReviewRequestSchema)
    const review = await contractsContainer.updateContractReviewUseCase.execute({
      ...input,
      ...body,
    })
    return NextResponse.json({ review })
  },
)
