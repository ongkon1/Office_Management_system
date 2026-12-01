-- Retire Annual Leave from new requests and balance additions.
-- Existing requests and balances still reference the original type.
-- Recovery: drizzle/recovery/0024_retire_annual_leave.sql
UPDATE leave_types SET is_active=FALSE WHERE type_key='annual';
