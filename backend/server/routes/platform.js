import { Router } from 'express'
import { database } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { provisionUniversity } from '../universityProvisioning.js'

const router = Router()

router.use(requireAuth, requireRole('platform_admin'))

router.get('/universities', async (_request, response) => {
  const result = await database.query(
    `SELECT university.id, university.name, university.slug,
            university.is_active, university.created_at,
            COUNT(DISTINCT member.id) FILTER (WHERE member.role = 'admin') AS admin_count,
            COUNT(DISTINCT member.id) AS user_count
     FROM universities AS university
     LEFT JOIN app_users AS member ON member.university_id = university.id
     GROUP BY university.id
     ORDER BY university.name`,
  )
  return response.json({ universities: result.rows })
})

router.post('/universities', async (request, response) => {
  const name = typeof request.body?.name === 'string' ? request.body.name.trim() : ''
  const slug = typeof request.body?.slug === 'string' ? request.body.slug.trim() : ''
  if (!name || name.length > 160) {
    return response.status(400).json({ error: 'University name must be between 1 and 160 characters' })
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return response.status(400).json({ error: 'Slug must contain lowercase letters, numbers, and hyphens' })
  }

  const client = await database.connect()
  try {
    await client.query('BEGIN')
    const provisioned = await provisionUniversity(client, name, slug)
    await client.query('COMMIT')
    return response.status(201).json(provisioned)
  } catch (error) {
    await client.query('ROLLBACK')
    if (error.code === '23505') {
      return response.status(409).json({ error: 'That university slug already exists' })
    }
    throw error
  } finally {
    client.release()
  }
})

export default router
