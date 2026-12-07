import { Router } from 'express'
import { database } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()

async function calculateOrderItems(items, universityId) {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: 'At least one menu item is required' }
  }

  const requestedItems = []
  for (const requestedItem of items) {
    const menuItemId = Number(requestedItem.menuItemId)
    const quantity = Number(requestedItem.quantity)
    if (!Number.isSafeInteger(menuItemId) || menuItemId < 1
      || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return { error: 'Each order item must reference a menu item with a quantity from 1 to 20' }
    }
    requestedItems.push({ menuItemId, quantity })
  }

  const menuResult = await database.query(
    `SELECT id, name, price, available
     FROM menu_items
     WHERE university_id = $1 AND id = ANY($2::bigint[])`,
    [universityId, requestedItems.map((item) => item.menuItemId)],
  )
  const menuById = new Map(menuResult.rows.map((item) => [String(item.id), item]))
  const orderItems = []

  for (const requestedItem of requestedItems) {
    const menuItem = menuById.get(String(requestedItem.menuItemId))
    if (!menuItem || !menuItem.available) {
      return { error: 'Each order item must reference an available item at your university' }
    }
    orderItems.push({
      menuItemId: Number(menuItem.id),
      name: menuItem.name,
      quantity: requestedItem.quantity,
      unitPrice: Number(menuItem.price),
    })
  }

  return { orderItems }
}

router.get('/queue', requireAuth, requireRole('kitchen', 'admin'), async (request, response) => {
  const result = await database.query(
    `SELECT orders.id, orders.items, orders.total, orders.status,
            orders.created_at AS "createdAt", app_users.name AS "studentName"
     FROM orders
     JOIN app_users ON app_users.id = orders.student_id
       AND app_users.university_id = orders.university_id
     WHERE orders.university_id = $1 AND orders.status NOT IN ('collected', 'cancelled')
     ORDER BY orders.created_at ASC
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

router.get('/mine', requireAuth, async (request, response) => {
  const result = await database.query(
    `SELECT id, items, total, status, created_at AS "createdAt"
     FROM orders
     WHERE university_id = $1 AND student_id = $2
     ORDER BY created_at DESC`,
    [request.user.universityId, request.user.sub],
  )

  return response.json({
    orders: result.rows.map((order) => ({
      ...order,
      id: `CB-${String(order.id).padStart(4, '0')}`,
      total: Number(order.total),
    })),
  })
})

router.post('/', requireAuth, requireRole('student'), async (request, response) => {
  const { orderItems, error } = await calculateOrderItems(
    request.body?.items,
    request.user.universityId,
  )
  if (error) {
    return response.status(400).json({ error })
  }

  const total = orderItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const result = await database.query(
    `INSERT INTO orders (university_id, student_id, items, total, status)
     VALUES ($1, $2, $3, $4, 'received')
     RETURNING id, items, total, status, created_at AS "createdAt"`,
    [request.user.universityId, request.user.sub, JSON.stringify(orderItems), total],
  )
  const order = {
    ...result.rows[0],
    id: `CB-${String(result.rows[0].id).padStart(4, '0')}`,
    total: Number(result.rows[0].total),
  }

  request.app.get('io').to(`university:${request.user.universityId}`).emit('order:created', order)
  return response.status(201).json({ order })
})

router.patch('/:id/cancel', requireAuth, requireRole('student'), async (request, response) => {
  const orderId = request.params.id.replace(/^CB-/, '')
  if (!/^\d+$/.test(orderId)) {
    return response.status(404).json({ error: 'Order not found' })
  }

  const result = await database.query(
    `UPDATE orders
     SET status = 'cancelled'
     WHERE id = $1 AND university_id = $2 AND student_id = $3 AND status = 'received'
     RETURNING id, items, total, status, created_at AS "createdAt"`,
    [orderId, request.user.universityId, request.user.sub],
  )
  if (result.rowCount === 0) {
    const existingOrder = await database.query(
      'SELECT 1 FROM orders WHERE id = $1 AND university_id = $2 AND student_id = $3',
      [orderId, request.user.universityId, request.user.sub],
    )
    if (existingOrder.rowCount === 0) {
      return response.status(404).json({ error: 'Order not found' })
    }
    return response.status(409).json({ error: 'Only orders that are still received can be cancelled' })
  }

  const order = {
    ...result.rows[0],
    id: `CB-${String(result.rows[0].id).padStart(4, '0')}`,
    total: Number(result.rows[0].total),
  }
  request.app.get('io').to(`university:${request.user.universityId}`).emit('order:updated', order)
  return response.json({ order })
})

router.patch('/:id/status', requireAuth, requireRole('kitchen', 'admin'), async (request, response) => {
  const allowedStatuses = ['received', 'preparing', 'ready', 'collected']
  const { status } = request.body
  if (!allowedStatuses.includes(status)) {
    return response.status(400).json({ error: 'Status must be received, preparing, ready, or collected' })
  }

  const orderId = request.params.id.replace(/^CB-/, '')
  if (!/^\d+$/.test(orderId)) {
    return response.status(404).json({ error: 'Order not found' })
  }

  const result = await database.query(
    `UPDATE orders
     SET status = $1
     WHERE id = $2 AND university_id = $3 AND status != 'cancelled'
     RETURNING id, items, total, status, created_at AS "createdAt"`,
    [status, orderId, request.user.universityId],
  )
  if (result.rowCount === 0) {
    return response.status(404).json({ error: 'Order not found' })
  }

  const order = {
    ...result.rows[0],
    id: `CB-${String(result.rows[0].id).padStart(4, '0')}`,
    total: Number(result.rows[0].total),
  }
  request.app.get('io').to(`university:${request.user.universityId}`).emit('order:updated', order)
  return response.json({ order })
})

export default router
