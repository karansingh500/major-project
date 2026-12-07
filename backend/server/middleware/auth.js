import jwt from 'jsonwebtoken'

const jwtSecret = process.env.JWT_SECRET || 'development-only-secret'

export function createToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      name: user.name,
      role: user.role,
      universityId: user.universityId,
    },
    jwtSecret,
    { expiresIn: '2h' },
  )
}

export function requireAuth(request, response, next) {
  const authorization = request.headers.authorization
  const token = authorization?.startsWith('Bearer ')
    ? authorization.slice(7)
    : null

  if (!token) {
    return response.status(401).json({ error: 'Authentication token is required' })
  }

  try {
    request.user = jwt.verify(token, jwtSecret)
    const isPlatformAdmin = request.user.role === 'platform_admin'
      && request.user.universityId == null
    const isUniversityUser = request.user.role !== 'platform_admin'
      && Boolean(request.user.universityId)
    if (!isPlatformAdmin && !isUniversityUser) {
      return response.status(401).json({ error: 'Authentication token is missing its university' })
    }
    return next()
  } catch {
    return response.status(401).json({ error: 'Authentication token is invalid or expired' })
  }
}

export function requireRole(...roles) {
  return (request, response, next) => {
    if (!roles.includes(request.user.role)) {
      return response.status(403).json({ error: 'You do not have permission for this action' })
    }
    return next()
  }
}
