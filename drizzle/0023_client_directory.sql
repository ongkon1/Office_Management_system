-- Recovery: drizzle/recovery/0023_client_directory.sql
CREATE TABLE clients (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) COLLATE utf8mb4_0900_as_ci NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_client_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE tasks ADD COLUMN client_id CHAR(36) NULL,
  ADD CONSTRAINT fk_task_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT;
