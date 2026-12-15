import { describe, expect, it } from 'vitest'

import { PreviewContactImportUseCase } from '@server/data-import/application/use-cases/preview-contact-import.use-case'
import { SpreadsheetImportForbiddenError } from '@server/data-import/domain/errors'
import type { UserRole } from '@server/auth/domain/user.entity'

import { spreadsheetBody } from '../../fixtures/spreadsheet-body'

const actor = { actorTenantId: 'tenant-1', actorId: 'owner-1', actorRole: 'OWNER' as UserRole }

describe('PreviewContactImportUseCase', () => {
  const useCase = new PreviewContactImportUseCase()

  it('returns normalized contacts and the reason of each invalid row', async () => {
    const rows = await useCase.execute({
      ...actor,
      locale: 'pt-BR',
      body: spreadsheetBody([
        'Nome;E-mail;Telefone;Tipo;Observações',
        'Ana Souza;Ana@Example.test;(35) 99999-0000;Proprietário;Chaves na portaria',
        'Bruno;bruno@example.test;;inquilino;',
        'Carla;sem-arroba;;Inquilino;',
        '=HYPERLINK("x");dani@example.test;;Inquilino;',
        'Eva;ana@example.test;;Corretor;',
        'Ana de novo;ana@example.test;;Inquilino;',
      ]),
    })

    expect(rows[0]).toEqual({
      rowNumber: 2,
      label: 'Ana Souza · Ana@Example.test',
      data: {
        name: 'Ana Souza',
        email: 'ana@example.test',
        phone: '(35) 99999-0000',
        type: 'OWNER',
        notes: 'Chaves na portaria',
      },
      issues: [],
    })
    expect(rows[1].data).toMatchObject({ type: 'RENTER', phone: null, notes: null })
    expect(rows[2]).toMatchObject({
      label: 'Carla · sem-arroba',
      data: null,
      issues: [{ path: 'email' }],
    })
    expect(rows[3]).toMatchObject({
      data: null,
      issues: [{ path: 'name', message: 'A célula não pode começar com =, +, - ou @.' }],
    })
    expect(rows[4]).toMatchObject({ data: null, issues: [{ path: 'type' }] })
    expect(rows[5]).toEqual({
      rowNumber: 7,
      label: 'Ana de novo · ana@example.test',
      data: null,
      issues: [{ path: 'email', message: 'Repetida: o mesmo valor já está na linha 2.' }],
    })
  })

  it('accepts phone digits and symbols and refuses a formula in the phone', async () => {
    const rows = await useCase.execute({
      ...actor,
      locale: 'pt-BR',
      body: spreadsheetBody([
        'Nome;E-mail;Telefone;Tipo',
        'Ana;ana@example.test;+55 35 99999-0000;Inquilino',
        'Bia;bia@example.test;=1+1;Inquilino',
        'Caio;caio@example.test;@x;Inquilino',
      ]),
    })

    expect(rows[0]).toMatchObject({ data: { phone: '+55 35 99999-0000' }, issues: [] })
    for (const row of rows.slice(1))
      expect(row).toMatchObject({
        data: null,
        issues: [{ path: 'phone', message: 'Telefone inválido.' }],
      })
  })

  it('accepts the English template and answers in the request locale', async () => {
    const rows = await useCase.execute({
      ...actor,
      locale: 'en-US',
      body: spreadsheetBody(['Name,Email,Type', 'Ana,ana@example.test,Tenant', 'Bia,,Owner']),
    })

    expect(rows[0].data).toMatchObject({ type: 'RENTER' })
    expect(rows[1].issues[0].message).toBe('Enter a valid email address.')
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)(
    'refuses %s before reading the spreadsheet',
    async (actorRole) => {
      await expect(
        useCase.execute({ ...actor, actorRole, locale: 'pt-BR', body: new Uint8Array() }),
      ).rejects.toThrow(SpreadsheetImportForbiddenError)
    },
  )
})
