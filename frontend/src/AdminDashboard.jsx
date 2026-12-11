import { useEffect, useState } from 'react'
import { apiRequest } from './api.js'
import './Dashboard.css'

const categories = ['Quick bites', 'Full meals', 'Drinks']
const statuses = ['received', 'preparing', 'ready', 'collected']

const newMenuItem = {
  name: '',
  description: '',
  price: '',
  time: '',
  category: categories[0],
  tag: '',
  emoji: '',
  color: 'green',
}

const newUniversity = { name: '', slug: '' }

export default function AdminDashboard({ session, onLogout, onHome }) {
  const [activeSection, setActiveSection] = useState('Overview')
  const [summary, setSummary] = useState(null)
  const [menuItems, setMenuItems] = useState([])
  const [orders, setOrders] = useState([])
  const [users, setUsers] = useState([])
  const [itemForm, setItemForm] = useState(newMenuItem)
  const [universityForm, setUniversityForm] = useState(newUniversity)
  const [createdUniversity, setCreatedUniversity] = useState(null)
  const [staffInviteCode, setStaffInviteCode] = useState('')
  const [error, setError] = useState('')
  const [isLoaded, setIsLoaded] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let isCurrent = true
    async function loadDashboard() {
      try {
        const [summaryResult, menuResult, ordersResult, usersResult] = await Promise.all([
          apiRequest(session, '/api/admin/summary'),
          apiRequest(session, '/api/admin/menu'),
          apiRequest(session, '/api/admin/orders'),
          apiRequest(session, '/api/admin/users'),
        ])
        if (isCurrent) {
          setSummary(summaryResult.summary)
          setMenuItems(menuResult.items)
          setOrders(ordersResult.orders)
          setUsers(usersResult.users)
          setError('')
          setIsLoaded(true)
        }
      } catch (requestError) {
        if (isCurrent) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load admin data')
          setIsLoaded(true)
        }
      }
    }

    loadDashboard()
    return () => {
      isCurrent = false
    }
  }, [session, refreshKey])

  async function createMenuItem(event) {
    event.preventDefault()
    setError('')
    try {
      await apiRequest(session, '/api/admin/menu', {
        method: 'POST',
        body: JSON.stringify(itemForm),
      })
      setItemForm(newMenuItem)
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to add menu item')
    }
  }

  async function updateMenuItem(item) {
    setError('')
    try {
      await apiRequest(session, `/api/admin/menu/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify(item),
      })
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save menu item')
    }
  }

  async function deleteMenuItem(itemId) {
    setError('')
    try {
      await apiRequest(session, `/api/admin/menu/${itemId}`, { method: 'DELETE' })
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete menu item')
    }
  }

  async function updateOrderStatus(orderId, status) {
    setError('')
    try {
      await apiRequest(session, `/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update order')
    }
  }

  async function generateStaffInvite() {
    setError('')
    setStaffInviteCode('')
    try {
      const result = await apiRequest(session, '/api/admin/staff-invite', { method: 'POST' })
      setStaffInviteCode(result.staffInviteCode)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to generate staff invitation')
    }
  }

  async function createUniversity(event) {
    event.preventDefault()
    setError('')
    setCreatedUniversity(null)
    try {
      const result = await apiRequest(session, '/api/admin/universities', {
        method: 'POST',
        body: JSON.stringify(universityForm),
      })
      setCreatedUniversity(result)
      setUniversityForm(newUniversity)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to add university')
    }
  }

  function updateMenuField(itemId, field, value) {
    setMenuItems((current) => current.map((item) => (
      item.id === itemId ? { ...item, [field]: value } : item
    )))
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <div className="dashboard-brand-group">
          <a className="brand dashboard-brand" href="/" onClick={(event) => {
            event.preventDefault()
            onHome()
          }} aria-label="CampusBite home">
            <span className="brand-mark">✦</span>
            <span>campus<span>bite</span></span>
          </a>
          <p className="eyebrow">CAFETERIA PARTNER</p>
          <h1>{session.user.universityName}</h1>
        </div>
        <div className="dashboard-account">
          <span>{session.user.name}</span>
          <button className="logout-button" onClick={onLogout} type="button">Log out</button>
        </div>
      </header>

      <nav className="dashboard-tabs" aria-label="Admin dashboard sections">
        {['Overview', 'Menu', 'Orders', 'Users', 'Add university'].map((section) => (
          <button
            className={activeSection === section ? 'dashboard-tab active' : 'dashboard-tab'}
            key={section}
            onClick={() => setActiveSection(section)}
            type="button"
          >
            {section}
          </button>
        ))}
      </nav>

      {error && <p className="dashboard-error" role="alert">{error}</p>}
      {!isLoaded ? (
        <p className="dashboard-message" role="status">Loading cafeteria data…</p>
      ) : (
        <>
          {activeSection === 'Overview' && (
            <section>
              <div className="dashboard-heading">
                <div><p className="eyebrow">CAFETERIA OPERATIONS</p><h2>Overview</h2></div>
                <button className="dashboard-secondary" onClick={() => setRefreshKey((key) => key + 1)} type="button">Refresh data</button>
              </div>
              <div className="dashboard-stat-grid">
                {[
                  ['Users', summary?.users],
                  ['Kitchen staff', summary?.staff],
                  ['Menu items', summary?.menu_items],
                  ['All orders', summary?.orders],
                  ['Active orders', summary?.active_orders],
                ].map(([label, value]) => (
                  <article className="dashboard-stat" key={label}>
                    <span>{label}</span>
                    <strong>{value ?? '—'}</strong>
                  </article>
                ))}
              </div>
              <p className="dashboard-hint">This dashboard only shows data for {session.user.universityName}.</p>
            </section>
          )}

          {activeSection === 'Add university' && (
            <section>
              <div className="dashboard-heading">
                <div><p className="eyebrow">GROW THE NETWORK</p><h2>Add a university</h2></div>
              </div>
              <form className="dashboard-form" onSubmit={createUniversity}>
                <label>University name<input value={universityForm.name} maxLength={160} onChange={(event) => setUniversityForm((current) => ({ ...current, name: event.target.value }))} required /></label>
                <label>URL slug<input value={universityForm.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={(event) => setUniversityForm((current) => ({ ...current, slug: event.target.value }))} placeholder="example-university" required /></label>
                <button className="dashboard-primary" type="submit">Add university</button>
              </form>
              {createdUniversity && (
                <div className="dashboard-secret" role="status">
                  <h3>{createdUniversity.university.name} is ready</h3>
                  <strong>Staff invitation code</strong>
                  <code>{createdUniversity.staffInviteCode}</code>
                  <p>The partner can register by entering this cafeteria name. Copy and share the staff code securely; it cannot be retrieved later.</p>
                </div>
              )}
            </section>
          )}

          {activeSection === 'Menu' && (
            <section>
              <div className="dashboard-heading">
                <div><p className="eyebrow">CAFETERIA CATALOG</p><h2>Manage menu</h2></div>
              </div>
              <form className="dashboard-form" onSubmit={createMenuItem}>
                <h3>Add menu item</h3>
                <label>Name<input value={itemForm.name} maxLength={120} onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })} required /></label>
                <label>Description<input value={itemForm.description} onChange={(event) => setItemForm({ ...itemForm, description: event.target.value })} /></label>
                <label>Price<input type="number" min="0" step="0.01" value={itemForm.price} onChange={(event) => setItemForm({ ...itemForm, price: event.target.value })} required /></label>
                <label>Prep time (minutes)<input type="number" min="0" step="1" value={itemForm.time} onChange={(event) => setItemForm({ ...itemForm, time: event.target.value })} required /></label>
                <label>Category<select value={itemForm.category} onChange={(event) => setItemForm({ ...itemForm, category: event.target.value })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
                <label>Tag<input value={itemForm.tag} onChange={(event) => setItemForm({ ...itemForm, tag: event.target.value })} /></label>
                <label>Emoji<input value={itemForm.emoji} maxLength={12} onChange={(event) => setItemForm({ ...itemForm, emoji: event.target.value })} /></label>
                <button className="dashboard-primary" type="submit">Add item</button>
              </form>

              <div className="dashboard-list">
                {menuItems.map((item) => (
                  <form
                    className="dashboard-menu-item"
                    key={item.id}
                    onSubmit={(event) => {
                      event.preventDefault()
                      updateMenuItem(item)
                    }}
                  >
                    <label>Name<input value={item.name} onChange={(event) => updateMenuField(item.id, 'name', event.target.value)} required /></label>
                    <label>Description<input value={item.description} onChange={(event) => updateMenuField(item.id, 'description', event.target.value)} /></label>
                    <label>Price<input type="number" min="0" step="0.01" value={item.price} onChange={(event) => updateMenuField(item.id, 'price', event.target.value)} required /></label>
                    <label>Prep time<input type="number" min="0" step="1" value={item.time} onChange={(event) => updateMenuField(item.id, 'time', event.target.value)} required /></label>
                    <label>Category<select value={item.category} onChange={(event) => updateMenuField(item.id, 'category', event.target.value)}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
                    <label className="dashboard-checkbox"><input type="checkbox" checked={item.available} onChange={(event) => updateMenuField(item.id, 'available', event.target.checked)} /> Available</label>
                    <div className="dashboard-row-actions">
                      <button className="dashboard-secondary" type="submit">Save changes</button>
                      <button className="dashboard-danger" onClick={() => deleteMenuItem(item.id)} type="button">Delete</button>
                    </div>
                  </form>
                ))}
                {menuItems.length === 0 && <p className="dashboard-message">No menu items yet.</p>}
              </div>
            </section>
          )}

          {activeSection === 'Orders' && (
            <section>
              <div className="dashboard-heading">
                <div><p className="eyebrow">CAMPUS ORDERS</p><h2>Orders</h2></div>
                <button className="dashboard-secondary" onClick={() => setRefreshKey((key) => key + 1)} type="button">Refresh</button>
              </div>
              <div className="dashboard-list">
                {orders.map((order) => (
                  <article className="dashboard-order" key={order.id}>
                    <div><strong>{order.id}</strong><p>{order.studentName} · ₹{order.total}</p><small>{order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}</small></div>
                    {order.status === 'cancelled' ? (
                      <span className="dashboard-role">Cancelled</span>
                    ) : (
                      <select aria-label={`Status for ${order.id}`} value={order.status} onChange={(event) => updateOrderStatus(order.id, event.target.value)}>
                        {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                      </select>
                    )}
                  </article>
                ))}
                {orders.length === 0 && <p className="dashboard-message">No orders yet.</p>}
              </div>
            </section>
          )}

          {activeSection === 'Users' && (
            <section>
              <div className="dashboard-heading">
                <div><p className="eyebrow">UNIVERSITY ACCOUNTS</p><h2>Users and staff</h2></div>
                <button className="dashboard-secondary" onClick={generateStaffInvite} type="button">Generate staff invite</button>
              </div>
              {staffInviteCode && (
                <div className="dashboard-secret" role="status">
                  <strong>Copy this staff invitation code now:</strong>
                  <code>{staffInviteCode}</code>
                  <p>Generating another code will invalidate this one.</p>
                </div>
              )}
              <div className="dashboard-list">
                {users.map((user) => (
                  <article className="dashboard-user" key={user.id}>
                    <div><strong>{user.name}</strong><p>{user.email}</p></div>
                    <span className="dashboard-role">{user.role}</span>
                  </article>
                ))}
                {users.length === 0 && <p className="dashboard-message">No user accounts yet.</p>}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  )
}
