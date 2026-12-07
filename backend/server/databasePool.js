import dns from 'node:dns'
import pg from 'pg'

const { Pool } = pg

export async function createDatabasePool(connectionString, options = {}) {
  const connectionUrl = new URL(connectionString)
  const poolOptions = {
    max: 5,
    ssl: { rejectUnauthorized: true },
    ...options,
  }

  if (connectionUrl.hostname.includes('.neon.tech')) {
    try {
      dns.setServers(['1.1.1.1', '1.0.0.1'])
      const addresses = await dns.promises.resolve4(connectionUrl.hostname)
      if (addresses.length > 0) {
        const hostname = connectionUrl.hostname
        connectionUrl.hostname = addresses[0]
        connectionUrl.searchParams.delete('sslmode')
        return new Pool({
          ...poolOptions,
          connectionString: connectionUrl.toString(),
          ssl: {
            servername: hostname,
            rejectUnauthorized: true,
          },
        })
      }
    } catch (error) {
      console.warn('Public DNS fallback for Neon was unavailable:', error.message)
    }
  }

  return new Pool({
    ...poolOptions,
    connectionString,
  })
}
