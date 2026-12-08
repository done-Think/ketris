CREATE INDEX CONCURRENTLY "opportunities_interested_email_trgm_idx" ON "opportunities" USING GIN ("interestedEmail" gin_trgm_ops);
