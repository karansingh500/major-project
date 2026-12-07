import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)
const keyLength = 64

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = await scrypt(password, salt, keyLength)
  return `scrypt$${salt}$${hash.toString('hex')}`
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false
  const [algorithm, salt, hashHex] = storedHash.split('$')
  if (
    algorithm !== 'scrypt'
    || !salt
    || typeof hashHex !== 'string'
    || !new RegExp(`^[0-9a-f]{${keyLength * 2}}$`, 'i').test(hashHex)
  ) {
    return false
  }

  const expectedHash = Buffer.from(hashHex, 'hex')
  const actualHash = await scrypt(password, salt, keyLength)
  return timingSafeEqual(expectedHash, actualHash)
}
