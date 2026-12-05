CREATE INDEX CONCURRENTLY "properties_tenant_updated_at_id_idx" ON "properties" ("tenantId", "updatedAt" DESC, "id");
