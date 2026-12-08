-- A proposal used to allow exactly one contract, even a canceled one, so a manager who canceled
-- a contract with a mistake could not issue the correct one. A proposal now allows one contract
-- that is not canceled at a time. The new partial unique index is weaker than the old unique
-- index, so existing data always satisfies it.

-- DropIndex
DROP INDEX "contracts_sourceOpportunityId_key";

-- CreateIndex
CREATE UNIQUE INDEX "contracts_one_open_per_opportunity" ON "contracts"("sourceOpportunityId") WHERE (status <> 'CANCELED');

-- CreateIndex
CREATE INDEX "contracts_sourceOpportunityId_idx" ON "contracts"("sourceOpportunityId");
