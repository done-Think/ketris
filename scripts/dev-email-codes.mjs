#!/usr/bin/env node
// Desenvolvimento local apenas: em localhost o SES não envia e-mails, mas o código já foi gravado
// (como SHA-256 de 6 dígitos) antes da tentativa de envio. Este script recupera os códigos ainda
// válidos testando os 1.000.000 valores possíveis. Recusa qualquer banco fora de localhost.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import dotenv from 'dotenv'
import pg from 'pg'

dotenv.config({ path: resolve(import.meta.dirname, '../apps/web/.env'), quiet: true })

const url = new URL(process.env.DATABASE_URL ?? '')
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
  console.error(`Recusado: DATABASE_URL não é local (${url.hostname}).`)
  process.exit(1)
}
url.searchParams.delete('schema')
// Prisma grava DateTime como timestamp sem fuso, em UTC.
pg.types.setTypeParser(1114, (value) => new Date(`${value.replace(' ', 'T')}Z`))

const table = new Map()
for (let i = 0; i < 1_000_000; i++) {
  const code = String(i).padStart(6, '0')
  table.set(createHash('sha256').update(code).digest('hex'), code)
}

const queries = [
  [
    'cadastro/troca de e-mail',
    `SELECT c."targetEmail" AS email, c.purpose::text AS kind, c."codeHash", c."expiresAt", c."createdAt"
     FROM email_verification_codes c WHERE c."consumedAt" IS NULL AND c."expiresAt" > now()`,
  ],
  [
    'posse de e-mail',
    `SELECT c.email, 'OWNERSHIP' AS kind, c."codeHash", c."expiresAt", c."createdAt"
     FROM email_ownership_codes c WHERE c."consumedAt" IS NULL AND c."expiresAt" > now()`,
  ],
  [
    'recuperação de senha',
    `SELECT u.email, 'PASSWORD_RESET' AS kind, c."codeHash", c."expiresAt", c."createdAt"
     FROM password_reset_codes c JOIN users u ON u.id = c."userId" WHERE c."consumedAt" IS NULL AND c."expiresAt" > now()`,
  ],
]

const watch = process.argv.includes('--watch')
const outFile = resolve(import.meta.dirname, '../.local/email-codes.txt')

async function snapshot() {
  const client = new pg.Client({ connectionString: url.toString() })
  await client.connect()
  const rows = []
  try {
    for (const [, sql] of queries) {
      try {
        rows.push(...(await client.query(sql)).rows)
      } catch (error) {
        rows.push({ error: error.message })
      }
    }
  } finally {
    await client.end()
  }
  const lines = rows.filter((r) => r.error).map((r) => `erro: ${r.error}`)
  const codes = rows.filter((r) => !r.error).sort((a, b) => b.createdAt - a.createdAt)
  if (!codes.length) lines.push('Nenhum código pendente.')
  for (const r of codes) {
    const left = Math.round((new Date(r.expiresAt) - Date.now()) / 60000)
    lines.push(
      `${table.get(r.codeHash) ?? '??????'}  ${r.kind.padEnd(14)} ${r.email}  (expira em ${left} min)`,
    )
  }
  return `atualizado ${new Date().toISOString()}\n${lines.join('\n')}\n`
}

if (!watch) {
  process.stdout.write(await snapshot())
} else {
  mkdirSync(dirname(outFile), { recursive: true })
  console.log(`Observando códigos; gravando em ${outFile} (Ctrl+C para sair).`)
  let last = ''
  for (;;) {
    try {
      const text = await snapshot()
      writeFileSync(outFile, text)
      const body = text.split('\n').slice(1).join('\n')
      if (body !== last) process.stdout.write(text)
      last = body
    } catch (error) {
      writeFileSync(outFile, `erro: ${error.message}\n`)
    }
    await new Promise((r) => setTimeout(r, 3000))
  }
}
