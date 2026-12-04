import { NextResponse } from 'next/server'

import { assertApiDocsPublished } from '@server/openapi/docs-access'
import { getSwaggerUiHtml } from '@server/openapi/swagger-ui-page'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (_request: Request) => {
  assertApiDocsPublished()
  return new NextResponse(getSwaggerUiHtml(), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
})
