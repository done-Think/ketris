CREATE INDEX CONCURRENTLY "contacts_tenant_created_at_id_idx" ON "contacts" ("tenantId", "createdAt" DESC, "id");
