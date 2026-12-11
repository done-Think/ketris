import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { contractsContainer } from '@server/contracts/container'
import { contractIdParamsSchema } from '@server/contracts/schemas/contract.schema'
import { amendContractRequestSchema } from '@server/contracts/schemas/contract-workflow.schema'
import type { ContractRouteContext } from '@server/contracts/types/route-context'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: ContractRouteContext) => {
    const actor = await requireBearerAuth(request, authContainer.tokenService)
    const { id } = await parseRouteParams(context.params, contractIdParamsSchema)
    const body = await parseJsonBody(request, amendContractRequestSchema)
    const result = await contractsContainer.amendContractUseCase.execute({
      actorTenantId: actor.tenantId,
      actorId: actor.sub,
      actorRole: actor.role,
      contractId: id,
      amount: body.amount ?? null,
      effectiveFrom: body.effectiveFrom ?? null,
      guaranteeType: body.guaranteeType ?? null,
      notes: body.notes ?? null,
      documentId: body.documentId ?? null,
      reason: body.reason,
    })
    return NextResponse.json(result)
  },
)
