import { useEffect, useState } from 'react'
import { apiRequest } from './api.js'
import './Dashboard.css'

const statuses = ['received', 'preparing', 'ready', 'collected']

export default function KitchenDashboard({ session, onLogout, onHome }) {
  const [orders, setOrders] = useState([])
  const [error, setError] = useState('')
  const [isLoaded, setIsLoaded] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let isCurrent = true
    let isRequestInFlight = false
    async function loadQueue() {
      if (isRequestInFlight) return
      isRequestInFlight = true
      try {
        const result = await apiRequest(session, '/api/orders/queue')
        if (isCurrent) {
          setOrders(result.orders)
          setError('')
          setIsLoaded(true)
        }
      } catch (requestError) {
        if (isCurrent) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load kitchen orders')
          setIsLoaded(true)
        }
      } finally {
        isRequestInFlight = false
      }
    }

    loadQueue()
    const refreshTimer = window.setInterval(loadQueue, 15000)

    return () => {
      isCurrent = false
      window.clearInterval(refreshTimer)
    }
  }, [session, refreshKey])

  async function updateOrderStatus(orderId, status) {
    setError('')
    try {
      const result = await apiRequest(session, `/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setOrders((current) => current
        .map((order) => order.id === orderId ? { ...order, status: result.order.status } : order)
        .filter((order) => order.status !== 'collected'))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update order')
    }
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
          <p className="eyebrow">KITCHEN DASHBOARD</p>
          <h1>{session.user.universityName}</h1>
        </div>
        <div className="dashboard-account">
          <span>{session.user.name}</span>
          <button className="logout-button" onClick={onLogout} type="button">Log out</button>
        </div>
      </header>

      {error && <p className="dashboard-error" role="alert">{error}</p>}
      <section>
        <div className="dashboard-heading">
          <div><p className="eyebrow">LIVE ORDER QUEUE</p><h2>Incoming orders</h2></div>
          <button className="dashboard-secondary" onClick={() => setRefreshKey((key) => key + 1)} type="button">Refresh</button>
        </div>
        {!isLoaded ? (
          <p className="dashboard-message" role="status">Loading kitchen orders…</p>
        ) : (
          <div className="dashboard-list">
            {orders.map((order) => (
              <article className="dashboard-order" key={order.id}>
                <div>
                  <strong>{order.id} · {order.studentName}</strong>
                  <p>₹{order.total} · {new Date(order.createdAt).toLocaleString()}</p>
                  <small>{order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}</small>
                </div>
                <select
                  aria-label={`Status for ${order.id}`}
                  value={order.status}
                  onChange={(event) => updateOrderStatus(order.id, event.target.value)}
                >
                  {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </article>
            ))}
            {orders.length === 0 && <p className="dashboard-message">No active orders right now.</p>}
          </div>
        )}
      </section>
    </main>
  )
}
