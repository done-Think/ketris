CREATE INDEX CONCURRENTLY "property_addresses_street_trgm_idx" ON "property_addresses" USING GIN ("street" gin_trgm_ops);
