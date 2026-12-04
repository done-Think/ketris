import { NextResponse } from 'next/server'

import { assertApiDocsPublished } from '@server/openapi/docs-access'
import { generateOpenApiDocument } from '@server/openapi/registry'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (_request: Request) => {
  assertApiDocsPublished()
  return NextResponse.json(generateOpenApiDocument())
})
