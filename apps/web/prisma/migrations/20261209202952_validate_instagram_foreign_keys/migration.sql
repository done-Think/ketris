SET lock_timeout = '5s';
SET statement_timeout = '60s';
ALTER TABLE "instagram_connections"
  VALIDATE CONSTRAINT "instagram_connections_connectedBy_tenantId_fkey";
ALTER TABLE "instagram_oauth_states"
  VALIDATE CONSTRAINT "instagram_oauth_states_tenantId_fkey",
  VALIDATE CONSTRAINT "instagram_oauth_states_actorId_tenantId_fkey";
ALTER TABLE "instagram_publications"
  VALIDATE CONSTRAINT "instagram_publications_propertyId_tenantId_fkey",
  VALIDATE CONSTRAINT "instagram_publications_requestedBy_tenantId_fkey";
RESET lock_timeout;
RESET statement_timeout;
