CREATE INDEX CONCURRENTLY "contracts_tenant_created_at_id_idx" ON "contracts" ("tenantId", "createdAt" DESC, "id");
