BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM contracts WHERE "dueDay" NOT BETWEEN 1 AND 31 OR "startDate" >= "endDate" OR amount <= 0)
    OR EXISTS (SELECT 1 FROM charges WHERE amount <= 0) THEN
    RAISE EXCEPTION 'Invalid contract or charge data. Run the integrity preflight and correct records before migrating.';
  END IF;
END $$;
ALTER TABLE contracts
  ADD CONSTRAINT contracts_due_day_check CHECK ("dueDay" BETWEEN 1 AND 31) NOT VALID,
  ADD CONSTRAINT contracts_dates_check CHECK ("startDate" < "endDate") NOT VALID,
  ADD CONSTRAINT contracts_amount_positive_check CHECK (amount > 0) NOT VALID;
ALTER TABLE charges ADD CONSTRAINT charges_amount_positive_check CHECK (amount > 0) NOT VALID;
COMMIT;
