import { Router } from 'express'
import { database } from '../db.js'

const router = Router()

router.get('/', async (_request, response) => {
  const result = await database.query(
    `SELECT id, name, slug
     FROM universities
     WHERE is_active = TRUE
     ORDER BY name`,
  )

  return response.json({
    universities: result.rows.map((university) => ({
      ...university,
      id: String(university.id),
    })),
  })
})

export default router
