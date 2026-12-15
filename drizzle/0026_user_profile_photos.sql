-- Store self-service avatar images with the account that owns them.
-- Recovery: drizzle/recovery/0026_user_profile_photos.sql
CREATE TABLE user_profile_photos (
  user_id CHAR(36) PRIMARY KEY,
  photo_id CHAR(36) NOT NULL,
  image MEDIUMBLOB NOT NULL,
  UNIQUE KEY uq_user_profile_photos_id (photo_id),
  CONSTRAINT fk_user_profile_photos_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
