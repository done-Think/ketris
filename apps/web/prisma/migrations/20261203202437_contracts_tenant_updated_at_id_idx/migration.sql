CREATE INDEX CONCURRENTLY "contracts_tenant_updated_at_id_idx" ON "contracts" ("tenantId", "updatedAt" DESC, "id");
