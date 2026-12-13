-- Record HR as the creator of self-assigned tasks without requiring review.
-- Recovery: drizzle/recovery/0025_hr_self_tasks.sql
ALTER TABLE tasks
  DROP CHECK chk_task_review_origin,
  MODIFY COLUMN creator_role ENUM('team_lead','employee','hr_manager') NOT NULL DEFAULT 'team_lead',
  ADD CONSTRAINT chk_task_review_origin CHECK(creator_role<>'employee' OR review_state<>'not_required');
