import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from 'pg'
import { describe, expect, it } from 'vitest'
import { getDatabaseUrl } from '@server/db/database-url'
import { maintenanceProviderFingerprint } from '../../infrastructure/prisma-maintenance-provider.repository'

const providers = [
  ['a', 't1', 'JOÃO  da Silva', '(51) 99999-0000', ' Joao@Example.test', 'Old note', false, '2020'],
  ['b', 't1', 'joão da silva', '51999990000', 'joao@example.test', null, true, '2021'],
  ['c', 't1', 'João da Silva', '51 99999 0000', 'JOAO@example.test', null, true, '2022'],
  ['d', 't2', 'JOÃO  da Silva', '(51) 99999-0000', ' Joao@Example.test', null, true, '2020'],
  ['e', 't1', 'Maria\tSouza ', null, null, null, true, '2020'],
] as const

describe('maintenance provider fingerprint migration', () => {
  it('gives the code fingerprint to one provider per tenant and keeps the duplicates unchanged', async () => {
    const client = new Client({ connectionString: getDatabaseUrl() })
    const schema = 'provider_fingerprint_' + randomUUID().replaceAll('-', '')
    await client.connect()
    try {
      await client.query('BEGIN')
      await client.query(`CREATE SCHEMA "${schema}"`)
      await client.query(`SET LOCAL search_path TO "${schema}"`)
      await client.query(
        'CREATE TABLE maintenance_providers (LIKE public.maintenance_providers INCLUDING ALL)',
      )
      for (const [id, tenantId, name, phone, email, notes, active, year] of providers) {
        await client.query(
          `INSERT INTO maintenance_providers (id, "tenantId", name, phone, email, notes, fingerprint, active, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)`,
          [id, tenantId, name, phone, email, notes, `old-${id}`, active, `${year}-01-01`],
        )
      }
      await client.query(
        await readFile(
          path.resolve(
            'prisma/migrations/20261207210000_maintenance_providers_normalized_fingerprint/migration.sql',
          ),
          'utf8',
        ),
      )
      const rows = (
        await client.query<{ id: string; fingerprint: string }>(
          'SELECT id, fingerprint FROM maintenance_providers ORDER BY id',
        )
      ).rows
      const code = Object.fromEntries(
        providers.map(([id, , name, phone, email]) => [
          id,
          maintenanceProviderFingerprint({ name, phone, email }),
        ]),
      )
      expect(new Set([code.a, code.b, code.c, code.d]).size).toBe(1)
      expect(rows).toEqual([
        { id: 'a', fingerprint: 'old-a' },
        { id: 'b', fingerprint: code.b },
        { id: 'c', fingerprint: 'old-c' },
        { id: 'd', fingerprint: code.d },
        { id: 'e', fingerprint: code.e },
      ])
    } finally {
      await client.query('ROLLBACK')
      await client.end()
    }
  })
})
