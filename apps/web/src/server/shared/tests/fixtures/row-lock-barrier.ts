import pg from 'pg'
import { getDatabaseUrl } from '@server/db/database-url'

const blockedByHolder = `
  WITH RECURSIVE chain AS (
    SELECT pid FROM pg_stat_activity WHERE $1::int = ANY(pg_blocking_pids(pid))
    UNION
    SELECT activity.pid FROM pg_stat_activity activity
    JOIN chain ON chain.pid = ANY(pg_blocking_pids(activity.pid))
  )
  SELECT count(*)::int AS blocked FROM chain`

async function waitForBlockedSessions(observer: pg.Client, holderPid: number, expected: number) {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    const { rows } = await observer.query<{ blocked: number }>(blockedByHolder, [holderPid])
    if (rows[0].blocked >= expected) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error(`Expected ${expected} requests waiting for the locked row.`)
}

export async function runWhileRowIsLocked<T>(
  table: 'properties' | 'team_invitations',
  id: string,
  calls: (() => Promise<T>)[],
) {
  const holder = new pg.Client({ connectionString: getDatabaseUrl() })
  const observer = new pg.Client({ connectionString: getDatabaseUrl() })
  await Promise.all([holder.connect(), observer.connect()])
  try {
    await holder.query('BEGIN')
    const { rows } = await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')
    await holder.query(`SELECT id FROM "${table}" WHERE id = $1 FOR UPDATE`, [id])
    const results = Promise.all(calls.map((call) => call()))
    try {
      await waitForBlockedSessions(observer, rows[0].pid, calls.length)
    } finally {
      await holder.query('COMMIT')
    }
    return await results
  } finally {
    await Promise.all([holder.end(), observer.end()])
  }
}
