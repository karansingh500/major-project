const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'

export async function readJsonResponse(response, endpoint) {
  if (response.status === 204) return null

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('json')) {
    const hint = response.status === 404
      ? ' Check the service URL and restart the server if this route was recently added.'
      : ' Check the configured service URL and confirm the service is running.'
    throw new Error(
      `${endpoint} returned a non-JSON response (HTTP ${response.status}, ${contentType || 'unknown content type'}).${hint}`,
    )
  }

  try {
    return await response.json()
  } catch {
    throw new Error(`${endpoint} returned invalid JSON (HTTP ${response.status}).`)
  }
}

export async function apiRequest(session, path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${session.token}`,
      ...options.headers,
    },
  })
  const result = await readJsonResponse(response, path)
  if (!response.ok) {
    throw new Error(result?.error || 'The request could not be completed')
  }
  return result
}
