CREATE INDEX CONCURRENTLY "charges_tenant_updated_at_id_idx" ON "charges" ("tenantId", "updatedAt" DESC, "id");
