ALTER TABLE app_users
  ALTER COLUMN university_id DROP NOT NULL;

ALTER TABLE app_users
  DROP CONSTRAINT IF EXISTS app_users_role_check;

ALTER TABLE app_users
  ADD CONSTRAINT app_users_role_check
  CHECK (role IN ('student', 'kitchen', 'admin', 'platform_admin'));

ALTER TABLE app_users
  ADD CONSTRAINT app_users_platform_admin_tenant_check
  CHECK (
    (role = 'platform_admin' AND university_id IS NULL)
    OR (role <> 'platform_admin' AND university_id IS NOT NULL)
  );

DROP INDEX IF EXISTS app_users_university_email_lower_unique;

CREATE UNIQUE INDEX IF NOT EXISTS app_users_university_email_lower_unique
  ON app_users (university_id, lower(email))
  WHERE university_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS app_users_global_email_lower_unique
  ON app_users (lower(email))
  WHERE university_id IS NULL;
