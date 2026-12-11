import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import http from 'node:http'
import { Server } from 'socket.io'
import authRoutes from './routes/auth.js'
import menuRoutes from './routes/menu.js'
import orderRoutes from './routes/orders.js'
import adminRoutes from './routes/admin.js'
import studentRoutes from './routes/student.js'
import universityRoutes from './routes/universities.js'
import { database } from './db.js'

const app = express()
const server = http.createServer(app)
const clientOrigins = process.env.CLIENT_URL
  ? [process.env.CLIENT_URL]
  : [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5174',
    ]
const io = new Server(server, {
  cors: { origin: clientOrigins },
})
const port = Number(process.env.PORT) || 3001

app.set('io', io)
app.use(cors({ origin: clientOrigins }))
app.use(express.json({ limit: '100kb' }))

app.get('/api/health', (_request, response) => {
  database.query('SELECT 1')
    .then(() => response.json({ status: 'ok', service: 'cafeteria-api', database: 'connected' }))
    .catch((error) => {
      console.error('Database health check failed:', error.message)
      response.status(503).json({ status: 'degraded', service: 'cafeteria-api', database: 'unavailable' })
    })
})
app.use('/api/auth', authRoutes)
app.use('/api/universities', universityRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/student', studentRoutes)
app.use('/api/menu', menuRoutes)
app.use('/api/orders', orderRoutes)

app.use((error, _request, response, _next) => {
  console.error(error)
  response.status(500).json({ error: 'An unexpected server error occurred' })
})

io.on('connection', (socket) => {
  socket.emit('connection:ready', { connectedAt: new Date().toISOString() })
})

server.listen(port, () => {
  console.log(`Cafeteria API listening on http://localhost:${port}`)
})
