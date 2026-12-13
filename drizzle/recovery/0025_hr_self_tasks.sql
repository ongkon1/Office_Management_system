-- The original schema cannot represent HR task origins. The restored check
-- and enum must reject rollback once such tasks exist. Keep the forward schema
-- when rolling back application code to preserve their creator and review state.
ALTER TABLE tasks
  DROP CHECK chk_task_review_origin,
  ADD CONSTRAINT chk_task_review_origin CHECK(creator_role IN ('team_lead','employee') AND (creator_role='team_lead' OR review_state<>'not_required'));
ALTER TABLE tasks
  DROP CHECK chk_task_review_origin,
  MODIFY COLUMN creator_role ENUM('team_lead','employee') NOT NULL DEFAULT 'team_lead',
  ADD CONSTRAINT chk_task_review_origin CHECK(creator_role='team_lead' OR review_state<>'not_required');
