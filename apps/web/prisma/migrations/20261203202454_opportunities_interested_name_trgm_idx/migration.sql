CREATE INDEX CONCURRENTLY "opportunities_interested_name_trgm_idx" ON "opportunities" USING GIN ("interestedName" gin_trgm_ops);
