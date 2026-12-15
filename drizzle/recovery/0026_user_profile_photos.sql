-- Keep the forward schema when rolling back application code to retain photos.
-- Run this only when the stored photos are no longer needed.
UPDATE users u JOIN user_profile_photos p ON p.user_id=u.id
SET u.image_url=NULL WHERE u.image_url=CONCAT('/api/profile/photo?id=',p.photo_id);
DROP TABLE user_profile_photos;
