CREATE INDEX CONCURRENTLY "property_addresses_city_trgm_idx" ON "property_addresses" USING GIN ("city" gin_trgm_ops);
