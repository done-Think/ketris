SET lock_timeout = '5s';
SET statement_timeout = '60s';
ALTER TABLE contracts
  VALIDATE CONSTRAINT contracts_due_day_check,
  VALIDATE CONSTRAINT contracts_dates_check,
  VALIDATE CONSTRAINT contracts_amount_positive_check;
ALTER TABLE charges VALIDATE CONSTRAINT charges_amount_positive_check;
RESET lock_timeout;
RESET statement_timeout;
