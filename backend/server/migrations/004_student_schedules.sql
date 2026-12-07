CREATE TABLE IF NOT EXISTS student_schedules (
  student_id BIGINT NOT NULL,
  university_id BIGINT NOT NULL,
  schedule JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(schedule) = 'array'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, university_id),
  FOREIGN KEY (student_id, university_id)
    REFERENCES app_users(id, university_id)
    ON DELETE CASCADE
);
