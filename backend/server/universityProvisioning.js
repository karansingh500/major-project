import { createHash, randomBytes } from 'node:crypto'
import { menuItems } from './data.js'

function hashCode(code) {
  return createHash('sha256').update(code).digest('hex')
}

export async function seedMenuItems(client, universityId) {
  for (const item of menuItems) {
    await client.query(
      `INSERT INTO menu_items
         (university_id, name, description, price, prep_time, category, tag, emoji, color, available)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (university_id, name) DO NOTHING`,
      [
        universityId,
        item.name,
        item.description,
        item.price,
        item.prepTime,
        item.category,
        item.tag,
        item.emoji,
        item.color,
        item.available,
      ],
    )
  }
}

export async function provisionUniversity(client, name, slug) {
  const staffInviteCode = randomBytes(32).toString('hex')
  const result = await client.query(
    `INSERT INTO universities (name, slug, staff_invite_code_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, slug`,
    [name, slug, hashCode(staffInviteCode)],
  )
  const university = result.rows[0]

  await seedMenuItems(client, university.id)

  return { university, staffInviteCode }
}
