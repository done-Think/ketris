CREATE INDEX CONCURRENTLY "opportunities_tenant_updated_at_id_idx" ON "opportunities" ("tenantId", "updatedAt" DESC, "id");
