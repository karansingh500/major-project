import { Router } from 'express'
import { database } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/

router.use(requireAuth, requireRole('student'))

router.get('/schedule', async (request, response) => {
  const result = await database.query(
    `SELECT schedule, updated_at
     FROM student_schedules
     WHERE student_id = $1 AND university_id = $2`,
    [request.user.sub, request.user.universityId],
  )

  return response.json({
    schedule: result.rows[0]?.schedule || [],
    updatedAt: result.rows[0]?.updated_at || null,
  })
})

router.put('/schedule', async (request, response) => {
  const schedule = request.body?.schedule
  if (!Array.isArray(schedule) || schedule.length > 100) {
    return response.status(400).json({ error: 'Schedule must contain no more than 100 class times' })
  }

  const validSchedule = schedule.every((entry) => (
    entry
    && Number.isInteger(entry.day)
    && entry.day >= 0
    && entry.day <= 6
    && typeof entry.start === 'string'
    && timePattern.test(entry.start)
    && typeof entry.end === 'string'
    && timePattern.test(entry.end)
    && entry.end > entry.start
  ))
  if (!validSchedule) {
    return response.status(400).json({
      error: 'Each class needs a valid weekday, start time, and later end time',
    })
  }

  const normalizedSchedule = schedule.map(({ day, start, end }) => ({ day, start, end }))
  const result = await database.query(
    `INSERT INTO student_schedules (student_id, university_id, schedule)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (student_id, university_id)
     DO UPDATE SET schedule = EXCLUDED.schedule, updated_at = CURRENT_TIMESTAMP
     RETURNING schedule, updated_at`,
    [request.user.sub, request.user.universityId, JSON.stringify(normalizedSchedule)],
  )

  return response.json({
    schedule: result.rows[0].schedule,
    updatedAt: result.rows[0].updated_at,
  })
})

export default router
