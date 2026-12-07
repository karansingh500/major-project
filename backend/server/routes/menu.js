import { Router } from 'express'
import { database } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.get('/', requireAuth, async (request, response) => {
  const { category } = request.query
  const result = await database.query(
    `SELECT id, name, description, price, prep_time AS time, category, tag, emoji, color
     FROM menu_items
     WHERE university_id = $1
       AND available = TRUE
       AND ($2::text IS NULL OR lower(category) = lower($2))
     ORDER BY id`,
    [request.user.universityId, category ? String(category) : null],
  )

  return response.json({
    items: result.rows.map((item) => ({
      ...item,
      id: Number(item.id),
      price: Number(item.price),
      time: Number(item.time),
    })),
  })
})

export default router
