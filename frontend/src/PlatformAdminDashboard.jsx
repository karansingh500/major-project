import { useEffect, useState } from 'react'
import { apiRequest } from './api.js'
import './Dashboard.css'

export default function PlatformAdminDashboard({ session, onLogout }) {
  const [universities, setUniversities] = useState([])
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [newUniversity, setNewUniversity] = useState(null)
  const [error, setError] = useState('')
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    let isCurrent = true
    apiRequest(session, '/api/platform/universities')
      .then((result) => {
        if (isCurrent) {
          setUniversities(result.universities)
          setIsLoaded(true)
        }
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load universities')
          setIsLoaded(true)
        }
      })
    return () => {
      isCurrent = false
    }
  }, [session])

  async function createUniversity(event) {
    event.preventDefault()
    setError('')
    setNewUniversity(null)
    try {
      const result = await apiRequest(session, '/api/platform/universities', {
        method: 'POST',
        body: JSON.stringify({ name, slug }),
      })
      setUniversities((current) => [...current, {
        ...result.university,
        is_active: true,
        admin_count: '0',
        user_count: '0',
      }].sort((first, second) => first.name.localeCompare(second.name)))
      setNewUniversity(result)
      setName('')
      setSlug('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create university')
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <div><p className="eyebrow">PLATFORM OWNER</p><h1>Cafeteria management</h1></div>
        <div className="dashboard-account">
          <span>{session.user.name}</span>
          <button className="logout-button" onClick={onLogout} type="button">Log out</button>
        </div>
      </header>

      {error && <p className="dashboard-error" role="alert">{error}</p>}
      <section>
        <div className="dashboard-heading">
          <div><p className="eyebrow">CAFETERIA NETWORK</p><h2>Add a cafeteria</h2></div>
        </div>
        <form className="dashboard-form platform-form" onSubmit={createUniversity}>
          <label>Cafeteria name<input value={name} maxLength={160} onChange={(event) => setName(event.target.value)} required /></label>
          <label>URL slug<input value={slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={(event) => setSlug(event.target.value)} placeholder="example-cafeteria" required /></label>
          <button className="dashboard-primary" type="submit">Create cafeteria</button>
        </form>
        {newUniversity && (
          <div className="dashboard-secret" role="status">
            <h3>{newUniversity.university.name} is ready</h3>
            <strong>One-time first-admin setup code</strong>
            <code>{newUniversity.adminSetupCode}</code>
            <strong>Staff invitation code</strong>
            <code>{newUniversity.staffInviteCode}</code>
            <p>Copy and deliver these codes securely. They are not stored in readable form.</p>
          </div>
        )}
      </section>

      <section>
        <div className="dashboard-heading">
          <div><p className="eyebrow">PARTNERS</p><h2>Cafeterias</h2></div>
          <span className="dashboard-count">{universities.length} total</span>
        </div>
        {!isLoaded ? (
          <p className="dashboard-message" role="status">Loading universities…</p>
        ) : (
          <div className="dashboard-list">
            {universities.map((university) => (
              <article className="dashboard-university" key={university.id}>
                <div><strong>{university.name}</strong><p>{university.slug}</p></div>
                <span>{Number(university.admin_count)} admins</span>
                <span>{Number(university.user_count)} users</span>
                <span className="dashboard-role">{university.is_active ? 'Active' : 'Inactive'}</span>
              </article>
            ))}
            {universities.length === 0 && <p className="dashboard-message">No universities have been added.</p>}
          </div>
        )}
      </section>
    </main>
  )
}
