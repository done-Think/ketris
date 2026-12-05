CREATE INDEX CONCURRENTLY "properties_tenant_created_at_id_idx" ON "properties" ("tenantId", "createdAt" DESC, "id");
