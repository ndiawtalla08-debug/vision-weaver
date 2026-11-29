CREATE INDEX IF NOT EXISTS idx_announcement_images_announcement_position
ON announcement_images (announcement_id, position);