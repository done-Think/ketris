CREATE INDEX CONCURRENTLY "charges_tenant_created_at_id_idx" ON "charges" ("tenantId", "createdAt" DESC, "id");
