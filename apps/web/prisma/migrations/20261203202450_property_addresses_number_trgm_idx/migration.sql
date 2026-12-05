CREATE INDEX CONCURRENTLY "property_addresses_number_trgm_idx" ON "property_addresses" USING GIN ("number" gin_trgm_ops);
