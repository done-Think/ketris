import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { POST as preview } from '../../contacts/preview/route'
import {
  createImportActor,
  createImportTenant,
  spreadsheetRequest,
} from '../fixtures/import-actors'

const previewUrl = 'http://localhost/api/imports/contacts/preview'

describe('/api/imports/contacts/preview (integração)', () => {
  let tenantId: string
  let ownerToken: string
  let agentToken: string
  let renterToken: string
  let propertyOwnerToken: string
  const email = `preview-${randomUUID()}@example.test`

  beforeAll(async () => {
    tenantId = (await createImportTenant('Importação de contatos')).id
    ownerToken = (await createImportActor(tenantId, 'OWNER')).token
    agentToken = (await createImportActor(tenantId, 'AGENT')).token
    renterToken = (await createImportActor(tenantId, 'RENTER')).token
    propertyOwnerToken = (await createImportActor(tenantId, 'PROPERTY_OWNER')).token
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('previews each row without saving any contact', async () => {
    const csv = [
      'Nome;E-mail;Telefone;Tipo;Observações',
      `Ana;${email};;Proprietário;`,
      'Bruno;sem-email;;Inquilino;',
    ].join('\n')

    const response = await preview(await spreadsheetRequest(previewUrl, csv, ownerToken))

    expect(response.status).toBe(200)
    expect((await response.json()).rows).toMatchObject([
      { rowNumber: 2, data: { email, type: 'OWNER' }, issues: [] },
      { rowNumber: 3, label: 'Bruno · sem-email', data: null, issues: [{ path: 'email' }] },
    ])
    expect(await prisma.contact.count({ where: { tenantId } })).toBe(0)
  })

  it('refuses an XLSX file', async () => {
    const response = await preview(
      await spreadsheetRequest(previewUrl, new Uint8Array([0x50, 0x4b, 0x03, 0x04]), ownerToken),
    )

    expect(response.status).toBe(415)
    expect((await response.json()).error.code).toBe('SPREADSHEET_FORMAT_UNSUPPORTED')
  })

  it('answers 422 when a required column is missing', async () => {
    const response = await preview(await spreadsheetRequest(previewUrl, 'Nome\nAna', ownerToken))

    expect(response.status).toBe(422)
    expect((await response.json()).error.code).toBe('SPREADSHEET_COLUMNS_MISSING')
  })

  it('refuses the other roles', async () => {
    for (const token of [agentToken, renterToken, propertyOwnerToken]) {
      const response = await preview(
        await spreadsheetRequest(previewUrl, 'Nome;E-mail;Tipo\nAna;a@x.test;Inquilino', token),
      )

      expect(response.status).toBe(403)
    }
  })

  it('answers 401 without a token', async () => {
    const response = await preview(
      await spreadsheetRequest(previewUrl, 'Nome;E-mail;Tipo\nAna;a@x.test;Inquilino'),
    )

    expect(response.status).toBe(401)
  })
})
