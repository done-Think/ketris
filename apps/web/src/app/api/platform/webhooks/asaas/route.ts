import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { safeEqual } from '@server/instagram/public/token-vault'
import { getAsaasConfig } from '@server/platform/config/asaas'
import { platformContainer } from '@server/platform/container'
import { accessPaymentWebhookEventSchema } from '@server/platform/schemas/tenant-access-plan.schema'
import { UnauthorizedError } from '@server/shared/errors'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const runtime = 'nodejs'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const { webhookToken } = getAsaasConfig()
  if (!safeEqual(request.headers.get('asaas-access-token') ?? '', webhookToken))
    throw new UnauthorizedError('Token do webhook inválido.')
  const event = await parseJsonBody(request, accessPaymentWebhookEventSchema)
  await platformContainer.receiveAccessPaymentWebhookUseCase.execute(event)

  return NextResponse.json({ received: true }, { status: 200 })
})
