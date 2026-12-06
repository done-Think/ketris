-- Every renter account lives in the same system tenant, so the unique phone per tenant made two
-- renters from different agencies unable to share a phone (family line, number reassigned,
-- registration redone). The phone stays unique per tenant for every other role. The new partial
-- unique index is weaker than the old one, so existing data always satisfies it.

-- DropIndex
DROP INDEX "users_tenantId_phoneKey_key";

-- CreateIndex
CREATE UNIQUE INDEX "users_tenantId_phoneKey_not_renter_key" ON "users"("tenantId", "phoneKey") WHERE (role <> 'RENTER');
