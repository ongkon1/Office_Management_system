-- Back up configured limits before removing these columns.
ALTER TABLE clients
  DROP COLUMN weekly_limit_minutes,
  DROP COLUMN monthly_limit_minutes;
