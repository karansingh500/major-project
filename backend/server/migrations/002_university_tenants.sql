CREATE TABLE IF NOT EXISTS universities (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  slug TEXT NOT NULL UNIQUE,
  admin_setup_code_hash TEXT,
  staff_invite_code_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO universities (name, slug)
VALUES ('CampusBite Demo University', 'campusbite-demo')
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS university_id BIGINT REFERENCES universities(id);

UPDATE app_users
SET university_id = (SELECT id FROM universities WHERE slug = 'campusbite-demo')
WHERE university_id IS NULL;

ALTER TABLE app_users
  ALTER COLUMN university_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS app_users_id_university_unique_idx
  ON app_users (id, university_id);

DROP INDEX IF EXISTS app_users_email_lower_unique;

CREATE UNIQUE INDEX IF NOT EXISTS app_users_university_email_lower_unique
  ON app_users (university_id, lower(email));

CREATE TABLE IF NOT EXISTS menu_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  university_id BIGINT NOT NULL REFERENCES universities(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  prep_time INTEGER NOT NULL CHECK (prep_time >= 0),
  category TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  emoji TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT 'green',
  available BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (university_id, name)
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  university_id BIGINT NOT NULL REFERENCES universities(id),
  student_id BIGINT NOT NULL,
  items JSONB NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  total NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
  status TEXT NOT NULL CHECK (status IN ('received', 'preparing', 'ready', 'collected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id, university_id)
    REFERENCES app_users(id, university_id)
);

CREATE INDEX IF NOT EXISTS orders_university_student_created_idx
  ON orders (university_id, student_id, created_at DESC);
