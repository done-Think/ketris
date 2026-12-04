CREATE INDEX CONCURRENTLY "opportunities_tenant_created_at_id_idx" ON "opportunities" ("tenantId", "createdAt" DESC, "id");
