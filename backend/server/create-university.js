import { database } from './db.js'
import { provisionUniversity } from './universityProvisioning.js'

const [name, slug] = process.argv.slice(2)
if (!name?.trim() || !slug || name.trim().length > 160 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  throw new Error('Usage: npm run university:create -- "University Name" university-slug')
}

const client = await database.connect()

try {
  await client.query('BEGIN')
  const { university, adminSetupCode, staffInviteCode } = await provisionUniversity(
    client,
    name.trim(),
    slug,
  )
  await client.query('COMMIT')
  console.log(`Created ${university.name} (${university.slug}).`)
  console.log(`One-time first-admin setup code: ${adminSetupCode}`)
  console.log(`Staff invitation code: ${staffInviteCode}`)
  console.log('Save these codes securely; they cannot be retrieved from the database.')
} catch (error) {
  await client.query('ROLLBACK')
  if (error.code === '23505') {
    throw new Error(`A university with slug "${slug}" already exists`)
  }
  throw error
} finally {
  client.release()
  await database.end()
}
