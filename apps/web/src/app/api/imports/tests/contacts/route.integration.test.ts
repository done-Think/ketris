import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { spreadsheetMaxRows } from '@shared/contracts/imports/spreadsheet-limits'

import { POST as commit } from '../../contacts/route'
import { POST as preview } from '../../contacts/preview/route'
import {
  createImportActor,
  createImportTenant,
  jsonRequest,
  spreadsheetRequest,
} from '../fixtures/import-actors'

const previewUrl = 'http://localhost/api/imports/contacts/preview'
const commitUrl = 'http://localhost/api/imports/contacts'

describe('/api/imports/contacts (integration)', () => {
  let tenantId: string
  let otherTenantId: string
  let ownerId: string
  let ownerToken: string
  let agentToken: string
  let renterToken: string
  let propertyOwnerToken: string
  const sharedEmail = `shared-${randomUUID()}@example.test`

  beforeAll(async () => {
    tenantId = (await createImportTenant('Importação de contatos')).id
    otherTenantId = (await createImportTenant('Outra imobiliária')).id
    const owner = await createImportActor(tenantId, 'OWNER')
    ownerId = owner.user.id
    ownerToken = owner.token
    agentToken = (await createImportActor(tenantId, 'AGENT')).token
    renterToken = (await createImportActor(tenantId, 'RENTER')).token
    propertyOwnerToken = (await createImportActor(tenantId, 'PROPERTY_OWNER')).token
    await prisma.contact.create({
      data: { tenantId: otherTenantId, name: 'De outro tenant', email: sharedEmail },
    })
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, otherTenantId] } } })
    await prisma.$disconnect()
  })

  it('previews, imports and does not duplicate when the same rows are sent again', async () => {
    const csv = [
      'Nome;E-mail;Telefone;Tipo;Observações',
      `Ana;${sharedEmail};;Proprietário;`,
      'Bruno;sem-email;;Inquilino;',
    ].join('\n')

    const previewResponse = await preview(await spreadsheetRequest(previewUrl, csv, ownerToken))
    const { rows } = await previewResponse.json()

    expect(previewResponse.status).toBe(200)
    expect(rows).toMatchObject([
      { rowNumber: 2, data: { email: sharedEmail, type: 'OWNER' }, issues: [] },
      { rowNumber: 3, label: 'Bruno · sem-email', data: null, issues: [{ path: 'email' }] },
    ])

    const valid = [{ rowNumber: 2, ...rows[0].data }]
    const first = await commit(jsonRequest(commitUrl, { rows: valid }, ownerToken))
    const again = await commit(jsonRequest(commitUrl, { rows: valid }, ownerToken))

    expect(await first.json()).toEqual({
      results: [{ rowNumber: 2, outcome: 'created', issues: [] }],
    })
    expect(await again.json()).toEqual({
      results: [{ rowNumber: 2, outcome: 'existing', issues: [] }],
    })
    const contacts = await prisma.contact.findMany({ where: { email: sharedEmail } })
    expect(contacts.map((contact) => contact.tenantId).sort()).toEqual(
      [tenantId, otherTenantId].sort(),
    )
    expect(contacts.find((contact) => contact.tenantId === tenantId)).toMatchObject({
      name: 'Ana',
      type: 'OWNER',
      createdById: ownerId,
    })
    expect(contacts.find((contact) => contact.tenantId === otherTenantId)?.name).toBe(
      'De outro tenant',
    )
  })

  it('imports the last row of a full spreadsheet that has a blank line in the middle', async () => {
    const lines = Array.from(
      { length: spreadsheetMaxRows },
      (_, index) => `Pessoa ${index};p${index}-${randomUUID()}@example.test;;Inquilino;`,
    )
    const csv = [
      'Nome;E-mail;Telefone;Tipo;Observações',
      ...lines.slice(0, 1000),
      '',
      ...lines.slice(1000),
    ].join('\n')

    const { rows } = await (
      await preview(await spreadsheetRequest(previewUrl, csv, ownerToken))
    ).json()
    const last = rows.at(-1)
    const response = await commit(
      jsonRequest(commitUrl, { rows: [{ rowNumber: last.rowNumber, ...last.data }] }, ownerToken),
    )

    expect(last.rowNumber).toBe(spreadsheetMaxRows + 2)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      results: [{ rowNumber: spreadsheetMaxRows + 2, outcome: 'created', issues: [] }],
    })
  })

  it('refuses a commit row that skips the validation, such as a formula', async () => {
    const response = await commit(
      jsonRequest(
        commitUrl,
        {
          rows: [
            {
              rowNumber: 2,
              name: '=HYPERLINK("x")',
              email: `f-${randomUUID()}@example.test`,
              phone: null,
              type: 'RENTER',
              notes: null,
            },
          ],
        },
        ownerToken,
      ),
    )

    expect(response.status).toBe(400)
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
      const previewResponse = await preview(
        await spreadsheetRequest(previewUrl, 'Nome;E-mail;Tipo\nAna;a@x.test;Inquilino', token),
      )
      const commitResponse = await commit(
        jsonRequest(
          commitUrl,
          {
            rows: [
              {
                rowNumber: 2,
                name: 'Ana',
                email: 'a@x.test',
                phone: null,
                type: 'RENTER',
                notes: null,
              },
            ],
          },
          token,
        ),
      )

      expect(previewResponse.status).toBe(403)
      expect(commitResponse.status).toBe(403)
    }
    expect(await prisma.contact.count({ where: { tenantId, email: 'a@x.test' } })).toBe(0)
  })

  it('answers 401 without a token', async () => {
    const response = await commit(jsonRequest(commitUrl, { rows: [] }))

    expect(response.status).toBe(401)
  })
})
