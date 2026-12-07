import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { createDatabasePool } from './databasePool.js'
const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDirectory, '../..')

dotenv.config({ path: path.join(projectRoot, '.env.local') })
dotenv.config({ path: path.join(projectRoot, '.env') })

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not configured. Run Neon setup or add it to .env.local.')
}

export const database = await createDatabasePool(process.env.DATABASE_URL)
