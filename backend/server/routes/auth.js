import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { users } from '../data.js'
import { database } from '../db.js'
import { createToken } from '../middleware/auth.js'
import { hashPassword, verifyPassword } from '../passwords.js'
import { seedMenuItems } from '../universityProvisioning.js'

const router = Router()
const roles = ['student', 'kitchen', 'admin']

function matchesInviteCode(value, storedHash, fallbackCode) {
  if (typeof value !== 'string') return false
  const expectedHash = storedHash || (
    typeof fallbackCode === 'string' && fallbackCode
      ? createHash('sha256').update(fallbackCode).digest('hex')
      : null
  )
  if (!expectedHash || !/^[a-f0-9]{64}$/i.test(expectedHash)) return false

  const valueHash = createHash('sha256').update(value).digest()
  const expectedBuffer = Buffer.from(expectedHash, 'hex')
  return timingSafeEqual(valueHash, expectedBuffer)
}

function publicUser(user) {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    universityId: user.university_id == null ? null : String(user.university_id),
    universityName: user.university_name || null,
  }
}

function universitySlug(name) {
  const base = name.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'cafeteria'
  return `${base}-${randomBytes(4).toString('hex')}`
}

router.post('/register', async (request, response) => {
  const body = request.body
  if (!body || typeof body !== 'object') {
    return response.status(400).json({ error: 'Registration details are required' })
  }

  const { name, email, password, role, inviteCode } = body
  const normalizedName = typeof name === 'string' ? name.trim() : ''
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
  const universityId = String(body.universityId ?? '')
  const normalizedUniversityName = typeof body.universityName === 'string'
    ? body.universityName.trim()
    : ''

  if (!normalizedName || normalizedName.length > 120) {
    return response.status(400).json({ error: 'Name must be between 1 and 120 characters' })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return response.status(400).json({ error: 'Enter a valid email address' })
  }
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return response.status(400).json({ error: 'Password must be between 12 and 128 characters' })
  }
  if (!roles.includes(role)) {
    return response.status(400).json({ error: 'Choose a valid account type' })
  }
  if (role === 'admin' && (!normalizedUniversityName || normalizedUniversityName.length > 160)) {
    return response.status(400).json({ error: 'Cafeteria name must be between 1 and 160 characters' })
  }
  if (role !== 'admin' && !/^[1-9]\d{0,18}$/.test(universityId)) {
    return response.status(400).json({ error: 'Choose a valid university' })
  }

  const passwordHash = await hashPassword(password)
  const client = await database.connect()
  let transactionOpen = false

  try {
    await client.query('BEGIN')
    transactionOpen = true

    let university
    if (role === 'admin') {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtextextended(lower($1), 0))',
        [normalizedUniversityName],
      )
      const universityResult = await client.query(
        `SELECT id, name, slug, staff_invite_code_hash
         FROM universities
         WHERE lower(name) = lower($1) AND is_active = TRUE
         ORDER BY id
         LIMIT 2
         FOR UPDATE`,
        [normalizedUniversityName],
      )
      if (universityResult.rowCount > 1) {
        await client.query('ROLLBACK')
        transactionOpen = false
        return response.status(409).json({
          error: 'Multiple cafeterias have that name. Contact support to choose the correct one.',
        })
      }

      university = universityResult.rows[0]
      if (university) {
        const existingAdmin = await client.query(
          "SELECT id FROM app_users WHERE role = 'admin' AND university_id = $1 LIMIT 1",
          [university.id],
        )
        if (existingAdmin.rowCount > 0) {
          await client.query('ROLLBACK')
          transactionOpen = false
          return response.status(409).json({
            error: 'That cafeteria already has a partner account. Select it and sign in instead.',
          })
        }
      } else {
        const createdUniversity = await client.query(
          `INSERT INTO universities (name, slug)
           VALUES ($1, $2)
           RETURNING id, name, slug`,
          [normalizedUniversityName, universitySlug(normalizedUniversityName)],
        )
        university = createdUniversity.rows[0]
      }
    } else {
      const universityResult = await client.query(
        `SELECT id, name, slug, staff_invite_code_hash
         FROM universities
         WHERE id = $1 AND is_active = TRUE
         ${role === 'kitchen' ? 'FOR UPDATE' : ''}`,
        [universityId],
      )
      university = universityResult.rows[0]
      if (!university) {
        await client.query('ROLLBACK')
        transactionOpen = false
        return response.status(400).json({ error: 'Choose an active university' })
      }
    }

    if (
      process.env.NODE_ENV === 'development'
      && university.slug === 'campusbite-demo'
      && users.some((candidate) => candidate.email.toLowerCase() === normalizedEmail)
    ) {
      await client.query('ROLLBACK')
      transactionOpen = false
      return response.status(409).json({ error: 'An account with this email already exists' })
    }

    if (
      role === 'kitchen'
      && !matchesInviteCode(
        inviteCode,
        university.staff_invite_code_hash,
        university.slug === 'campusbite-demo' ? process.env.STAFF_REGISTRATION_CODE : null,
      )
    ) {
      await client.query('ROLLBACK')
      transactionOpen = false
      return response.status(403).json({ error: 'A valid staff invitation code is required' })
    }

    if (role === 'admin') {
      await seedMenuItems(client, university.id)
    }

    const result = await client.query(
      `INSERT INTO app_users (name, email, password_hash, role, university_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, role, university_id`,
      [normalizedName, normalizedEmail, passwordHash, role, university.id],
    )
    await client.query('COMMIT')
    transactionOpen = false

    const user = publicUser({ ...result.rows[0], university_name: university?.name })
    return response.status(201).json({ user, token: createToken(user) })
  } catch (error) {
    if (transactionOpen) {
      await client.query('ROLLBACK')
    }
    if (error.code === '23505') {
      return response.status(409).json({ error: 'An account with this email already exists' })
    }
    throw error
  } finally {
    client.release()
  }
})

router.post('/login', async (request, response) => {
  const {
    email,
    password,
    role,
    universityId: requestedUniversityId,
  } = request.body || {}
  const universityId = String(requestedUniversityId ?? '')
  if (
    typeof email !== 'string'
    || typeof password !== 'string'
    || !roles.includes(role)
    || !/^[1-9]\d{0,18}$/.test(universityId)
  ) {
    return response.status(401).json({ error: 'Email or password is incorrect' })
  }

  const normalizedEmail = email.trim().toLowerCase()
  const result = await database.query(
    `SELECT u.id, u.name, u.email, u.password_hash, u.role,
            u.university_id, university.name AS university_name
     FROM app_users AS u
     JOIN universities AS university ON university.id = u.university_id
     WHERE lower(u.email) = $1 AND u.university_id = $2
       AND u.role = $3 AND university.is_active = TRUE`,
    [normalizedEmail, universityId, role],
  )
  const storedUser = result.rows[0]

  if (storedUser) {
    if (!await verifyPassword(password, storedUser.password_hash)) {
      return response.status(401).json({ error: 'Email or password is incorrect' })
    }
  } else if (process.env.NODE_ENV === 'development') {
    const universityResult = await database.query(
      `SELECT id, name, slug FROM universities
       WHERE id = $1 AND is_active = TRUE`,
      [universityId],
    )
    const university = universityResult.rows[0]
    const demoUser = users.find(
      (candidate) => candidate.email.toLowerCase() === normalizedEmail
        && candidate.password === password
        && candidate.role === role,
    )
    if (demoUser && university?.slug === 'campusbite-demo') {
      const user = publicUser({
        ...demoUser,
        university_id: university.id,
        university_name: university.name,
      })
      return response.json({ user, token: createToken(user) })
    }
  }

  if (!storedUser) {
    return response.status(401).json({ error: 'Email or password is incorrect' })
  }

  const user = publicUser(storedUser)
  return response.json({ user, token: createToken(user) })
})

export default router
