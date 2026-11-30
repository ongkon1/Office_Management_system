-- Restore the pre-deployment backup to preserve directory and task links before rolling back.
ALTER TABLE tasks DROP FOREIGN KEY fk_task_client, DROP COLUMN client_id;
DROP TABLE clients;
