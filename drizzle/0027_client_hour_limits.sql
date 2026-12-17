-- Recovery: drizzle/recovery/0027_client_hour_limits.sql
ALTER TABLE clients
  ADD COLUMN weekly_limit_minutes INT UNSIGNED NULL,
  ADD COLUMN monthly_limit_minutes INT UNSIGNED NULL;
