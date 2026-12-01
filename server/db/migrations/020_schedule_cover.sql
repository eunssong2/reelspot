ALTER TABLE schedules ADD COLUMN cover_asset_id uuid REFERENCES assets(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE upload_tasks ADD COLUMN cover_schedule_id uuid REFERENCES schedules(id);
ALTER TABLE upload_tasks ADD CONSTRAINT schedule_cover_upload_target
  CHECK (cover_schedule_id IS NULL OR cover_group_id IS NOT NULL);
