CREATE INDEX CONCURRENTLY "property_addresses_neighborhood_trgm_idx" ON "property_addresses" USING GIN ("neighborhood" gin_trgm_ops);
