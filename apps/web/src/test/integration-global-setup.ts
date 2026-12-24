import pg from 'pg'

import { assertTemporaryDatabaseUrl } from './temp-database-guard'

const functionSql = `
CREATE OR REPLACE FUNCTION test_only_default_active_access_until() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'ACTIVE' AND NEW."accessUntil" IS NULL AND NOT NEW."billingExempt" THEN
    NEW."accessUntil" := CURRENT_DATE + 3650;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql`

async function withClient(url: string, run: (client: pg.Client) => Promise<void>) {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await run(client)
  } finally {
    await client.end()
  }
}

export default async function setup() {
  const url = assertTemporaryDatabaseUrl(process.env.DATABASE_URL)
  await withClient(url, async (client) => {
    await client.query(functionSql)
    await client.query('DROP TRIGGER IF EXISTS test_only_default_active_access_until ON tenants')
    await client.query(
      'CREATE TRIGGER test_only_default_active_access_until BEFORE INSERT ON tenants FOR EACH ROW EXECUTE FUNCTION test_only_default_active_access_until()',
    )
  })

  return async function teardown() {
    await withClient(url, async (client) => {
      await client.query('DROP TRIGGER IF EXISTS test_only_default_active_access_until ON tenants')
      await client.query('DROP FUNCTION IF EXISTS test_only_default_active_access_until()')
    })
  }
}
