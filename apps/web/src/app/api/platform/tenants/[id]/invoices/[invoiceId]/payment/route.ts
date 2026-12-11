import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import { toPlatformInvoiceResponse } from '@server/platform/domain/platform-invoice'
import { toPlatformTenantResponse } from '@server/platform/domain/platform-tenant.entity'
import {
  BILLING_EDITOR_ROLES,
  requirePlatformAdminRole,
} from '@server/platform/require-platform-admin-role'
import { platformInvoiceParamsSchema } from '@server/platform/schemas/platform-invoice.schema'
import type { PlatformInvoiceRouteContext } from '@server/platform/types/http'
import { parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: PlatformInvoiceRouteContext) => {
    const actor = await requirePlatformAdminRole(
      request,
      platformContainer.tokenService,
      platformContainer.platformAdminRepository,
      BILLING_EDITOR_ROLES,
    )
    const { id, invoiceId } = await parseRouteParams(context.params, platformInvoiceParamsSchema)
    const { invoice, tenant } = await platformContainer.markPlatformInvoicePaidUseCase.execute({
      tenantId: id,
      invoiceId,
      actor: { id: actor.id, name: actor.name },
    })

    return NextResponse.json(
      {
        invoice: toPlatformInvoiceResponse(invoice, new Date()),
        tenant: toPlatformTenantResponse(tenant),
      },
      { status: 200 },
    )
  },
)
