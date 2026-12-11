import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import dotenv from 'dotenv'
import { users } from './data.js'
import { hashPassword } from './passwords.js'
import { createDatabasePool } from './databasePool.js'
import { seedMenuItems } from './universityProvisioning.js'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDirectory, '../..')

dotenv.config({ path: path.join(projectRoot, '.env.local') })
dotenv.config({ path: path.join(projectRoot, '.env') })

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is not configured. Add it to the root .env.local.')
}

const database = await createDatabasePool(connectionString, {
  max: 1,
})

try {
  await database.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       version TEXT PRIMARY KEY,
       applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
     )`,
  )

  const existingUsersTable = await database.query(
    "SELECT to_regclass('public.app_users') IS NOT NULL AS exists",
  )
  if (existingUsersTable.rows[0].exists) {
    await database.query(
      `INSERT INTO schema_migrations (version)
       VALUES ('001_app_users.sql')
       ON CONFLICT (version) DO NOTHING`,
    )
  }

  for (const migrationName of [
    '001_app_users.sql',
    '002_university_tenants.sql',
    '003_platform_admins.sql',
    '004_student_schedules.sql',
    '005_order_cancellation.sql',
  ]) {
    const alreadyApplied = await database.query(
      'SELECT 1 FROM schema_migrations WHERE version = $1',
      [migrationName],
    )
    if (alreadyApplied.rowCount > 0) continue

    const migration = await readFile(
      new URL(`./migrations/${migrationName}`, import.meta.url),
      'utf8',
    )
    const client = await database.connect()
    try {
      await client.query('BEGIN')
      await client.query(migration)
      await client.query(
        'INSERT INTO schema_migrations (version) VALUES ($1)',
        [migrationName],
      )
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
    console.log(`Database migration applied: ${migrationName}`)
  }

  const { rows: universities } = await database.query(
    'SELECT id FROM universities WHERE is_active = TRUE ORDER BY id',
  )
  const menuClient = await database.connect()
  let menuTransactionOpen = false
  try {
    await menuClient.query('BEGIN')
    menuTransactionOpen = true
    for (const university of universities) {
      await seedMenuItems(menuClient, university.id)
    }
    await menuClient.query('COMMIT')
    menuTransactionOpen = false
  } catch (error) {
    if (menuTransactionOpen) await menuClient.query('ROLLBACK')
    throw error
  } finally {
    menuClient.release()
  }
  console.log(`Sample menu ensured for ${universities.length} active cafeterias`)

  if (process.env.NODE_ENV === 'development') {
    const { rows: demoUniversities } = await database.query(
      "SELECT id FROM universities WHERE slug = 'campusbite-demo'",
    )
    const universityId = demoUniversities[0]?.id
    for (const user of users) {
      const existingUser = await database.query(
        'SELECT id FROM app_users WHERE university_id = $1 AND lower(email) = lower($2)',
        [universityId, user.email],
      )
      if (existingUser.rowCount === 0) {
        await database.query(
          `INSERT INTO app_users (name, email, password_hash, role, university_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [user.name, user.email, await hashPassword(user.password), user.role, universityId],
        )
      }
    }
    console.log('Development demo accounts are available for CampusBite Demo University')
  }
} finally {
  await database.end()
}
