import { describe, expect, it } from 'vitest'

import { standardizeOpenApiDocument } from '../standardize'

type Document = Parameters<typeof standardizeOpenApiDocument>[0]

function documentWith(paths: Record<string, object>): Document {
  return { openapi: '3.0.0', info: { title: 'T', version: '1' }, paths } as Document
}

const bearer = [{ bearerAuth: [] }]

function conflictOf(document: Document, path: string, method: 'get' | 'post') {
  const operation = document.paths[path]?.[method]
  const conflict = operation?.responses?.['409']
  return conflict && 'description' in conflict ? conflict.description : undefined
}

describe('standardizeOpenApiDocument trial expired conflict', () => {
  it('documents TRIAL_EXPIRED on authenticated changes', () => {
    const document = standardizeOpenApiDocument(
      documentWith({ '/crm/contacts': { post: { security: bearer, responses: {} } } }),
      () => false,
    )

    expect(conflictOf(document, '/crm/contacts', 'post')).toContain('TRIAL_EXPIRED')
  })

  it('adds TRIAL_EXPIRED to an existing conflict without repeating it', () => {
    const document = standardizeOpenApiDocument(
      documentWith({
        '/properties': {
          post: {
            security: bearer,
            responses: { '409': { description: 'Limite do plano (PLAN_LIMIT_REACHED).' } },
          },
        },
      }),
      () => true,
    )
    const description = conflictOf(document, '/properties', 'post') ?? ''

    expect(description).toContain('PLAN_LIMIT_REACHED')
    expect(description).toContain('CLIENT_UPDATE_REQUIRED')
    expect(description.match(/TRIAL_EXPIRED/g)).toHaveLength(1)
  })

  it('leaves reads, plan activation, public and platform routes out', () => {
    const document = standardizeOpenApiDocument(
      documentWith({
        '/properties': { get: { security: bearer, responses: {} } },
        '/tenants/current/subscription': { post: { security: bearer, responses: {} } },
        '/register': { post: { responses: {} } },
        '/platform/tenants': { post: { security: bearer, responses: {} } },
      }),
      () => false,
    )

    expect(conflictOf(document, '/properties', 'get')).not.toContain('TRIAL_EXPIRED')
    expect(conflictOf(document, '/tenants/current/subscription', 'post')).toBeUndefined()
    expect(conflictOf(document, '/register', 'post')).toBeUndefined()
    expect(conflictOf(document, '/platform/tenants', 'post')).toBeUndefined()
  })

  it('documents TRIAL_EXPIRED when reading a blocked screen', () => {
    const document = standardizeOpenApiDocument(
      documentWith({ '/face_check/sessions': { get: { security: bearer, responses: {} } } }),
      () => false,
    )

    expect(conflictOf(document, '/face_check/sessions', 'get')).toContain('TRIAL_EXPIRED')
  })

  it('documents SUBSCRIPTION_OVERDUE outside the payment routes', () => {
    const document = standardizeOpenApiDocument(
      documentWith({
        '/properties': { get: { security: bearer, responses: {} } },
        '/tenants/current/subscription': { post: { security: bearer, responses: {} } },
        '/platform/tenants': { post: { security: bearer, responses: {} } },
      }),
      () => false,
    )

    expect(conflictOf(document, '/properties', 'get')).toContain('SUBSCRIPTION_OVERDUE')
    expect(conflictOf(document, '/tenants/current/subscription', 'post')).toBeUndefined()
    expect(conflictOf(document, '/platform/tenants', 'post')).toBeUndefined()
  })
})
