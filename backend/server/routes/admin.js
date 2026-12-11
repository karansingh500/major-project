import { randomBytes, createHash } from 'node:crypto'
import { Router } from 'express'
import { database } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { provisionUniversity } from '../universityProvisioning.js'

const router = Router()
router.use(requireAuth, requireRole('admin'))

function formatMenuItem(item) {
  return {
    ...item,
    id: Number(item.id),
    price: Number(item.price),
    time: Number(item.time),
  }
}

function readMenuItem(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const description = typeof body?.description === 'string' ? body.description.trim() : ''
  const category = typeof body?.category === 'string' ? body.category.trim() : ''
  const tag = typeof body?.tag === 'string' ? body.tag.trim() : ''
  const emoji = typeof body?.emoji === 'string' ? body.emoji.trim() : ''
  const color = typeof body?.color === 'string' ? body.color.trim() : 'green'
  const price = Number(body?.price)
  const time = Number(body?.time)

  if (!name || name.length > 120 || !category || category.length > 80) {
    return { error: 'Name and category are required' }
  }
  if (!Number.isFinite(price) || price < 0 || price > 100000) {
    return { error: 'Enter a valid item price' }
  }
  if (!Number.isInteger(time) || time < 0 || time > 1440) {
    return { error: 'Preparation time must be between 0 and 1440 minutes' }
  }
  return { item: { name, description, category, tag, emoji, color, price, time } }
}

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

router.get('/summary', async (request, response) => {
  const result = await database.query(
    `SELECT
       (SELECT COUNT(*) FROM app_users WHERE university_id = $1)::int AS users,
       (SELECT COUNT(*) FROM app_users WHERE university_id = $1 AND role = 'kitchen')::int AS staff,
       (SELECT COUNT(*) FROM menu_items WHERE university_id = $1)::int AS menu_items,
       (SELECT COUNT(*) FROM orders WHERE university_id = $1)::int AS orders,
       (SELECT COUNT(*) FROM orders
        WHERE university_id = $1 AND status IN ('received', 'preparing'))::int AS active_orders`,
    [request.user.universityId],
  )
  return response.json({ summary: result.rows[0] })
})

router.get('/menu', async (request, response) => {
  const result = await database.query(
    `SELECT id, name, description, price, prep_time AS time,
            category, tag, emoji, color, available
     FROM menu_items
     WHERE university_id = $1
     ORDER BY id`,
    [request.user.universityId],
  )
  return response.json({ items: result.rows.map(formatMenuItem) })
})

router.post('/menu', async (request, response) => {
  const { item, error } = readMenuItem(request.body)
  if (error) return response.status(400).json({ error })

  const result = await database.query(
    `INSERT INTO menu_items
       (university_id, name, description, price, prep_time, category, tag, emoji, color)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, name, description, price, prep_time AS time,
               category, tag, emoji, color, available`,
    [
      request.user.universityId,
      item.name,
      item.description,
      item.price,
      item.time,
      item.category,
      item.tag,
      item.emoji,
      item.color,
    ],
  )
  return response.status(201).json({ item: formatMenuItem(result.rows[0]) })
})

router.patch('/menu/:id', async (request, response) => {
  const itemId = request.params.id
  if (!/^\d+$/.test(itemId)) {
    return response.status(404).json({ error: 'Menu item not found' })
  }
  const { item, error } = readMenuItem(request.body)
  if (error) return response.status(400).json({ error })
  if (typeof request.body.available !== 'boolean') {
    return response.status(400).json({ error: 'Availability must be true or false' })
  }

  const result = await database.query(
    `UPDATE menu_items
     SET name = $1, description = $2, price = $3, prep_time = $4,
         category = $5, tag = $6, emoji = $7, color = $8, available = $9
     WHERE id = $10 AND university_id = $11
     RETURNING id, name, description, price, prep_time AS time,
               category, tag, emoji, color, available`,
    [
      item.name,
      item.description,
      item.price,
      item.time,
      item.category,
      item.tag,
      item.emoji,
      item.color,
      request.body.available,
      itemId,
      request.user.universityId,
    ],
  )
  if (result.rowCount === 0) return response.status(404).json({ error: 'Menu item not found' })
  return response.json({ item: formatMenuItem(result.rows[0]) })
})

router.delete('/menu/:id', async (request, response) => {
  const itemId = request.params.id
  if (!/^\d+$/.test(itemId)) {
    return response.status(404).json({ error: 'Menu item not found' })
  }
  const result = await database.query(
    'DELETE FROM menu_items WHERE id = $1 AND university_id = $2',
    [itemId, request.user.universityId],
  )
  if (result.rowCount === 0) return response.status(404).json({ error: 'Menu item not found' })
  return response.status(204).end()
})

router.get('/orders', async (request, response) => {
  const result = await database.query(
    `SELECT orders.id, orders.items, orders.total, orders.status,
            orders.created_at AS "createdAt", app_users.name AS "studentName"
     FROM orders
     JOIN app_users ON app_users.id = orders.student_id
       AND app_users.university_id = orders.university_id
     WHERE orders.university_id = $1
     ORDER BY orders.created_at DESC
     LIMIT 100`,
    [request.user.universityId],
  )
  return response.json({
    orders: result.rows.map((order) => ({
      ...order,
      id: `CB-${String(order.id).padStart(4, '0')}`,
      total: Number(order.total),
    })),
  })
})

router.get('/users', async (request, response) => {
  const result = await database.query(
    `SELECT id, name, email, role, created_at AS "createdAt"
     FROM app_users
     WHERE university_id = $1
     ORDER BY created_at DESC`,
    [request.user.universityId],
  )
  return response.json({
    users: result.rows.map((user) => ({ ...user, id: String(user.id) })),
  })
})

router.post('/staff-invite', async (request, response) => {
  const staffInviteCode = randomBytes(32).toString('hex')
  const inviteHash = createHash('sha256').update(staffInviteCode).digest('hex')
  await database.query(
    'UPDATE universities SET staff_invite_code_hash = $1 WHERE id = $2',
    [inviteHash, request.user.universityId],
  )
  return response.status(201).json({ staffInviteCode })
})

export default router
