import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import AdminDashboard from './AdminDashboard.jsx'
import Landing from './Landing.jsx'
import KitchenDashboard from './KitchenDashboard.jsx'
import PlatformAdminDashboard from './PlatformAdminDashboard.jsx'
import TimetableUpload from './TimetableUpload.jsx'
import { apiRequest, readJsonResponse } from './api.js'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const ML_API_URL = import.meta.env.VITE_ML_API_URL || 'http://localhost:8000'

const sampleMenuItems = [
  {
    id: 1,
    name: 'Paneer Tikka Wrap',
    description: 'Smoky paneer, crisp greens, mint chutney',
    price: 85,
    time: 8,
    category: 'Quick bites',
    tag: 'Best match',
    emoji: '🌯',
    color: 'peach',
  },
  {
    id: 2,
    name: 'Masala Maggi Bowl',
    description: 'Classic noodles with vegetables and herbs',
    price: 60,
    time: 6,
    category: 'Quick bites',
    tag: 'Fastest',
    emoji: '🍜',
    color: 'yellow',
  },
  {
    id: 3,
    name: 'South Indian Thali',
    description: 'Rice, dal, two vegetables, curd and roti',
    price: 120,
    time: 14,
    category: 'Full meals',
    tag: 'Balanced',
    emoji: '🍛',
    color: 'green',
  },
  {
    id: 4,
    name: 'Cold Coffee',
    description: 'Chilled coffee, milk and a little sweetness',
    price: 70,
    time: 4,
    category: 'Drinks',
    tag: 'Popular',
    emoji: '🥤',
    color: 'blue',
  },
  {
    id: 5,
    name: 'Veggie Buddha Bowl',
    description: 'Brown rice, roasted vegetables and tahini',
    price: 135,
    time: 12,
    category: 'Full meals',
    tag: 'High protein',
    emoji: '🥗',
    color: 'green',
  },
  {
    id: 6,
    name: 'Fresh Lime Soda',
    description: 'Fresh lime, soda and a pinch of black salt',
    price: 45,
    time: 3,
    category: 'Drinks',
    tag: 'Refreshing',
    emoji: '🍋',
    color: 'yellow',
  },
]

const categories = ['All items', 'Quick bites', 'Full meals', 'Drinks']
const orderStatusLabels = {
  received: 'Received',
  preparing: 'Being prepared',
  ready: 'Ready for pickup',
  collected: 'Collected',
  cancelled: 'Cancelled',
}

function aiErrorMessage(error, fallback) {
  if (error instanceof TypeError) {
    return 'CampusBite AI is unavailable. Check that the ML service is running, then try again.'
  }
  return error instanceof Error ? error.message : fallback
}

function App() {
  const [showLanding, setShowLanding] = useState(true)
  const [activeRole, setActiveRole] = useState('student')
  const [session, setSession] = useState(() => {
    try {
      const savedSession = JSON.parse(localStorage.getItem('campusbite-session'))
      const savedUser = savedSession?.user
      const isValidSession = savedUser?.role === 'platform_admin'
        ? savedUser.universityId == null
        : Boolean(savedUser?.universityId)
      if (!isValidSession) {
        localStorage.removeItem('campusbite-session')
        return null
      }
      return savedSession
    } catch {
      return null
    }
  })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false)
  const [universities, setUniversities] = useState([])
  const [selectedUniversityId, setSelectedUniversityId] = useState('')
  const [universitiesError, setUniversitiesError] = useState('')
  const [menuItems, setMenuItems] = useState([])
  const [loadedMenuToken, setLoadedMenuToken] = useState(null)
  const [menuError, setMenuError] = useState('')
  const [activeCategory, setActiveCategory] = useState('All items')
  const [cart, setCart] = useState([])
  const [activeTab, setActiveTab] = useState('Menu')
  const [orders, setOrders] = useState([])
  const [ordersError, setOrdersError] = useState('')
  const [isLoadingOrders, setIsLoadingOrders] = useState(session?.user?.role === 'student')
  const [ordersRefreshKey, setOrdersRefreshKey] = useState(0)
  const [checkoutError, setCheckoutError] = useState('')
  const [orderConfirmation, setOrderConfirmation] = useState('')
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [cancellingOrderId, setCancellingOrderId] = useState(null)
  const [aiModal, setAiModal] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const [recommendations, setRecommendations] = useState([])
  const [recommendationForm, setRecommendationForm] = useState({
    breakMinutes: 15,
    budget: 150,
    nutritionGoal: 'balanced',
  })
  const handleBreakDetected = useCallback((breakTime) => {
    if (breakTime) {
      setRecommendationForm((current) => (
        current.breakMinutes === breakTime.minutes
          ? current
          : { ...current, breakMinutes: breakTime.minutes }
      ))
    }
  }, [])
  const [prepForm, setPrepForm] = useState({
    itemId: String(sampleMenuItems[0].id),
    kitchenLoad: 0.6,
  })
  const [prepTime, setPrepTime] = useState(null)
  const [demandForecast, setDemandForecast] = useState(null)
  const [demandForm, setDemandForm] = useState({
    itemId: String(sampleMenuItems[0].id),
    hour: 12,
  })
  const [sentimentResult, setSentimentResult] = useState(null)
  const [feedbackText, setFeedbackText] = useState('')

  useEffect(() => {
    let isCurrent = true

    async function loadUniversities() {
      try {
        const response = await fetch(`${API_URL}/api/universities`)
        const result = await readJsonResponse(response, '/api/universities')
        if (!response.ok) throw new Error(result.error || 'Unable to load universities')
        if (!Array.isArray(result.universities)) throw new Error('University list is unavailable')
        if (isCurrent) {
          setUniversities(result.universities)
          setUniversitiesError('')
        }
      } catch (error) {
        if (isCurrent) {
          setUniversitiesError(error instanceof Error ? error.message : 'Unable to load universities')
        }
      }
    }

    loadUniversities()
    return () => {
      isCurrent = false
    }
  }, [])

  useEffect(() => {
    if (!session?.token || !session.user.universityId) return undefined
    let isCurrent = true

    async function loadMenu() {
      try {
        const response = await fetch(`${API_URL}/api/menu`, {
          headers: { Authorization: `Bearer ${session.token}` },
        })
        const result = await readJsonResponse(response, '/api/menu')
        if (!response.ok) throw new Error(result.error || 'Unable to load this university menu')
        if (!Array.isArray(result.items)) throw new Error('Menu data is unavailable')
        if (isCurrent) {
          setMenuItems(result.items)
          setMenuError('')
          setLoadedMenuToken(session.token)
          if (result.items.length > 0) {
            setPrepForm((current) => ({ ...current, itemId: String(result.items[0].id) }))
            setDemandForm((current) => ({ ...current, itemId: String(result.items[0].id) }))
          }
        }
      } catch (error) {
        if (isCurrent) {
          setMenuError(error instanceof Error ? error.message : 'Unable to load this university menu')
          setLoadedMenuToken(session.token)
        }
      }
    }

    loadMenu()
    return () => {
      isCurrent = false
    }
  }, [session?.token, session?.user?.universityId])

  useEffect(() => {
    if (!session?.token || session.user.role !== 'student') {
      return undefined
    }

    let isCurrent = true
    let isRequestInFlight = false
    async function loadOrders(showLoading = false) {
      if (isRequestInFlight) return
      isRequestInFlight = true
      if (showLoading) setIsLoadingOrders(true)
      try {
        const result = await apiRequest(session, '/api/orders/mine')
        if (isCurrent) {
          setOrders(result.orders)
          setOrdersError('')
        }
      } catch (requestError) {
        if (isCurrent) {
          setOrdersError(requestError instanceof Error ? requestError.message : 'Unable to load your orders')
        }
      } finally {
        isRequestInFlight = false
        if (isCurrent && showLoading) setIsLoadingOrders(false)
      }
    }

    loadOrders(true)
    const refreshTimer = window.setInterval(() => loadOrders(), 15000)

    return () => {
      isCurrent = false
      window.clearInterval(refreshTimer)
    }
  }, [session, ordersRefreshKey])

  async function handleLogin(event) {
    event.preventDefault()
    setLoginError('')
    setIsSubmittingAuth(true)

    try {
      const response = await fetch(`${API_URL}/api/auth/${isRegistering ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          role: activeRole,
          ...(activeRole !== 'platform_admin' && { universityId: selectedUniversityId }),
          ...(isRegistering && {
            name: fullName,
            role: activeRole,
            inviteCode: activeRole === 'student' ? undefined : inviteCode,
          }),
        }),
      })
      const result = await readJsonResponse(response, `/api/auth/${isRegistering ? 'register' : 'login'}`)
      if (!response.ok) {
        throw new Error(result.error || (isRegistering ? 'Unable to create account' : 'Unable to sign in'))
      }
      if (result.user.role !== activeRole) {
        throw new Error(`This account belongs to the ${result.user.role} role. Select the matching portal to sign in.`)
      }

      localStorage.setItem('campusbite-session', JSON.stringify(result))
      setMenuItems([])
      setLoadedMenuToken(null)
      setMenuError('')
      setSession(result)
      setOrders([])
      setOrdersError('')
      setIsLoadingOrders(result.user.role === 'student')
      setOrderConfirmation('')
      setCheckoutError('')
      setCancellingOrderId(null)
      setPassword('')
      setFullName('')
      setInviteCode('')
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Unable to complete your request')
    } finally {
      setIsSubmittingAuth(false)
    }
  }

  function toggleAuthMode() {
    setIsRegistering((currentMode) => !currentMode)
    setLoginError('')
    setPassword('')
    setInviteCode('')
  }

  function handleLogout() {
    localStorage.removeItem('campusbite-session')
    setSession(null)
    setMenuItems([])
    setLoadedMenuToken(null)
    setMenuError('')
    setCart([])
    setActiveTab('Menu')
    setOrders([])
    setOrdersError('')
    setIsLoadingOrders(false)
    setOrderConfirmation('')
    setCheckoutError('')
    setCancellingOrderId(null)
  }

  const visibleItems = useMemo(
    () => {
      const currentMenu = loadedMenuToken === session?.token ? menuItems : []
      return activeCategory === 'All items'
        ? currentMenu
        : currentMenu.filter((item) => item.category === activeCategory)
    },
    [activeCategory, loadedMenuToken, menuItems, session?.token],
  )
  const isLoadingMenu = Boolean(session?.token && loadedMenuToken !== session.token)

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0)
  const cartTotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  )

  function addToCart(item) {
    setCart((currentCart) => {
      const existingItem = currentCart.find((cartItem) => cartItem.id === item.id)
      if (existingItem) {
        if (existingItem.quantity >= 20) return currentCart
        return currentCart.map((cartItem) =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem,
        )
      }
      return [...currentCart, { ...item, quantity: 1 }]
    })
  }

  function removeFromCart(itemId) {
    setCart((currentCart) => currentCart.filter((item) => item.id !== itemId))
    setCheckoutError('')
  }

  async function placeOrder() {
    if (cart.length === 0 || isCheckingOut) return
    setCheckoutError('')
    setOrderConfirmation('')
    setIsCheckingOut(true)
    try {
      const result = await apiRequest(session, '/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((item) => ({ menuItemId: item.id, quantity: item.quantity })),
        }),
      })
      if (!result?.order) throw new Error('The order was not returned by the server')
      setOrders((current) => [result.order, ...current.filter((order) => order.id !== result.order.id)])
      setOrderConfirmation(`Order ${result.order.id} placed. Pay at pickup.`)
      setCart([])
      setActiveTab('My orders')
    } catch (requestError) {
      setCheckoutError(requestError instanceof Error ? requestError.message : 'Unable to place your order')
    } finally {
      setIsCheckingOut(false)
    }
  }

  async function cancelOrder(orderId) {
    if (cancellingOrderId) return
    if (!window.confirm(`Cancel order ${orderId}? This cannot be undone.`)) return

    setOrdersError('')
    setOrderConfirmation('')
    setCancellingOrderId(orderId)
    try {
      const result = await apiRequest(session, `/api/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'PATCH',
      })
      if (!result?.order) throw new Error('The cancelled order was not returned by the server')
      setOrders((current) => current.map((order) => (
        order.id === orderId ? { ...order, status: result.order.status } : order
      )))
      setOrderConfirmation(`Order ${orderId} cancelled.`)
      setOrdersRefreshKey((key) => key + 1)
    } catch (requestError) {
      setOrdersError(requestError instanceof Error ? requestError.message : 'Unable to cancel this order')
    } finally {
      setCancellingOrderId(null)
    }
  }

  function openAiModal(modal) {
    setAiModal(modal)
    setAiError('')
    setRecommendations([])
    setPrepTime(null)
    setDemandForecast(null)
    setSentimentResult(null)
  }

  function closeAiModal() {
    if (!aiLoading) setAiModal(null)
  }

  async function getRecommendations(event) {
    event.preventDefault()
    setAiLoading(true)
    setAiError('')
    setRecommendations([])
    try {
      const response = await fetch(`${ML_API_URL}/recommend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: String(session.user.id),
          break_minutes: Number(recommendationForm.breakMinutes),
          budget: Number(recommendationForm.budget),
          nutrition_goal: recommendationForm.nutritionGoal,
          limit: 5,
        }),
      })
      const result = await readJsonResponse(response, `${ML_API_URL}/recommend`)
      if (!response.ok) throw new Error(result.detail || 'Unable to get recommendations')
      setRecommendations(result.recommendations || [])
    } catch (error) {
      setAiError(aiErrorMessage(error, 'Unable to get recommendations'))
    } finally {
      setAiLoading(false)
    }
  }

  async function predictPrepTime(event) {
    event.preventDefault()
    const item = menuItems.find((candidate) => String(candidate.id) === prepForm.itemId)
    if (!item) {
      setAiError('No menu item is available for a pickup estimate.')
      return
    }
    setAiLoading(true)
    setAiError('')
    setPrepTime(null)
    try {
      const response = await fetch(`${ML_API_URL}/predict/preparation-time`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: prepForm.itemId,
          category: item.category,
          historical_prep_time: item.time,
          kitchen_load: Number(prepForm.kitchenLoad),
          hour: new Date().getHours(),
        }),
      })
      const result = await readJsonResponse(response, `${ML_API_URL}/predict/preparation-time`)
      if (!response.ok) throw new Error(result.detail || 'Unable to predict preparation time')
      setPrepTime(result.predicted_prep_time)
    } catch (error) {
      setAiError(aiErrorMessage(error, 'Unable to predict preparation time'))
    } finally {
      setAiLoading(false)
    }
  }

  async function predictDemand(event) {
    event.preventDefault()
    if (menuItems.length === 0) {
      setAiError('No menu items are available for a demand forecast.')
      return
    }
    setAiLoading(true)
    setAiError('')
    setDemandForecast(null)
    try {
      const response = await fetch(`${ML_API_URL}/predict/demand`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: demandForm.itemId,
          hour: Number(demandForm.hour),
          day_of_week: new Date().getDay(),
        }),
      })
      const result = await readJsonResponse(response, `${ML_API_URL}/predict/demand`)
      if (!response.ok) throw new Error(result.detail || 'Unable to forecast demand')
      setDemandForecast(result.predicted_demand)
    } catch (error) {
      setAiError(aiErrorMessage(error, 'Unable to forecast demand'))
    } finally {
      setAiLoading(false)
    }
  }

  async function analyzeFeedback(event) {
    event.preventDefault()
    if (!feedbackText.trim()) {
      setAiError('Enter student feedback before analyzing it.')
      return
    }
    setAiLoading(true)
    setAiError('')
    setSentimentResult(null)
    try {
      const response = await fetch(`${ML_API_URL}/analyze/sentiment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: feedbackText }),
      })
      const result = await readJsonResponse(response, `${ML_API_URL}/analyze/sentiment`)
      if (!response.ok) throw new Error(result.detail || 'Unable to analyze feedback')
      setSentimentResult(result)
    } catch (error) {
      setAiError(aiErrorMessage(error, 'Unable to analyze feedback'))
    } finally {
      setAiLoading(false)
    }
  }

  function handleEnterApp(role) {
    setActiveRole(role)
    setIsRegistering(false)
    setLoginError('')
    setShowLanding(false)
  }

  if (showLanding) {
    return <Landing onEnterApp={handleEnterApp} />
  }

  if (!session) {
    return (
      <main className="login-shell">
        <section className="landing-card">
          <div className="landing-story">
            <a className="brand login-brand" href="/" aria-label="CampusBite home">
              <span className="brand-mark">✦</span>
              <span>campus<span>bite</span></span>
            </a>
            <div className="story-copy">
              <p className="eyebrow">YOUR BREAK, BETTER</p>
              <h1>Good food.<br /><em>Less waiting.</em></h1>
              <p>Choose a cafeteria, order ahead, track your pickup, and collect without waiting.</p>
            </div>
            <div className="story-orbit orbit-one">🥗</div>
            <div className="story-orbit orbit-two">🌯</div>
            <div className="story-orbit orbit-three">🥤</div>
            <div className="story-card">
              <span className="story-check">✓</span>
              <span><strong>Order ahead</strong><small>Pick up when it’s ready</small></span>
              <span className="story-arrow">↗</span>
            </div>
            <p className="story-footer">Fast food, simpler service <span>✦</span></p>
          </div>
          <div className="login-card">
            <p className="eyebrow">{isRegistering ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK'}</p>
            <h2>
              {isRegistering
                ? `Create ${activeRole === 'kitchen' ? 'staff' : activeRole.replace('_', ' ')} account`
                : activeRole === 'student'
                  ? 'Student sign in'
                  : activeRole === 'platform_admin'
                    ? 'Sign in to platform admin'
                    : `Sign in to ${activeRole} console`}
            </h2>
            <p className="login-subheading">
              {isRegistering
                ? activeRole === 'platform_admin'
                  ? 'Create the platform owner account with the setup code.'
                  : 'Create an account to continue to the cafeteria.'
                : activeRole === 'platform_admin'
                  ? 'Sign in to onboard cafeterias and manage the platform.'
                  : 'Use your cafeteria account to browse the menu and track orders.'}
            </p>
            <form onSubmit={handleLogin}>
              {activeRole !== 'platform_admin' && (
                <>
                  <label htmlFor="university">Cafeteria</label>
                  <select
                    id="university"
                    value={selectedUniversityId}
                    onChange={(event) => setSelectedUniversityId(event.target.value)}
                    required
                  >
                    <option value="" disabled>Select your cafeteria</option>
                    {universities.map((university) => (
                      <option key={university.id} value={university.id}>{university.name}</option>
                    ))}
                  </select>
                  {universitiesError && <p className="login-error" role="alert">{universitiesError}</p>}
                  {universities.length === 0 && !universitiesError && (
                    <p className="auth-note">No cafeterias are set up yet. Contact the platform owner.</p>
                  )}
                </>
              )}
              {isRegistering && (
                <>
                  <label htmlFor="full-name">Full name</label>
                  <input
                    id="full-name"
                    type="text"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    autoComplete="name"
                    maxLength={120}
                    required
                  />
                </>
              )}
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
              {isRegistering && activeRole !== 'student' && (
                <>
                  <label htmlFor="invite-code">
                    {activeRole === 'admin'
                      ? 'Admin setup code'
                      : activeRole === 'platform_admin'
                        ? 'Platform owner setup code'
                        : 'Staff invitation code'}
                  </label>
                  <input
                    id="invite-code"
                    type="password"
                    value={inviteCode}
                    onChange={(event) => setInviteCode(event.target.value)}
                    autoComplete="off"
                    required
                  />
                </>
              )}
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isRegistering ? 'At least 12 characters' : 'Enter your password'}
                autoComplete={isRegistering ? 'new-password' : 'current-password'}
                minLength={isRegistering ? 12 : undefined}
                maxLength={128}
                required
              />
              {isRegistering && activeRole === 'admin' && (
                <p className="auth-note">The setup code creates the first partner account for this cafeteria only and is invalidated after use.</p>
              )}
              {isRegistering && activeRole === 'platform_admin' && (
                <p className="auth-note">Only the first platform owner can register. Keep the setup code private and remove it after setup.</p>
              )}
              {loginError && <p className="login-error" role="alert">{loginError}</p>}
              <button
                className="checkout-button login-button"
                disabled={isSubmittingAuth || (activeRole !== 'platform_admin' && (!selectedUniversityId || universities.length === 0))}
                type="submit"
              >
                {isSubmittingAuth
                  ? isRegistering ? 'Creating account…' : 'Signing in…'
                  : isRegistering ? 'Create account' : 'Continue'} <span>→</span>
              </button>
            </form>
            <p className="auth-toggle">
              {isRegistering
                ? 'Already have an account?'
                : activeRole === 'admin' || activeRole === 'platform_admin' ? 'Platform account?' : 'New to CampusBite?'}
              <button type="button" onClick={toggleAuthMode}>
                {isRegistering
                  ? 'Sign in'
                  : activeRole === 'admin'
                    ? 'Set up first admin'
                    : activeRole === 'platform_admin' ? 'Set up platform owner' : 'Register'}
              </button>
            </p>
            {activeRole === 'admin' && !isRegistering && (
              <p className="auth-note">Admin setup requires an owner-issued code and is available only until the first admin account is created.</p>
            )}
            {activeRole === 'platform_admin' && !isRegistering && (
              <p className="auth-note">Only the platform owner can add cafeterias. Owner setup is a one-time process.</p>
            )}
            {import.meta.env.DEV && !isRegistering && activeRole === 'student' && (
              <p className="demo-hint">Demo account · karan@example.com</p>
            )}
          </div>
        </section>
      </main>
    )
  }

  if (session.user.role === 'platform_admin') {
    return <PlatformAdminDashboard session={session} onLogout={handleLogout} />
  }
  if (session.user.role === 'admin') {
    return <AdminDashboard session={session} onLogout={handleLogout} />
  }
  if (session.user.role === 'kitchen') {
    return <KitchenDashboard session={session} onLogout={handleLogout} />
  }

  const firstName = session.user.name.split(' ')[0]
  const initials = session.user.name.split(' ').map((name) => name[0]).join('').slice(0, 2)
  const activeOrder = orders.find((order) => !['collected', 'cancelled'].includes(order.status))

  return (
    <main className="app-shell">
      <header className="topbar">
        <a
          className="brand"
          href="/"
          onClick={(event) => {
            event.preventDefault()
            setShowLanding(true)
          }}
          aria-label="CampusBite home"
        >
          <span className="brand-mark">✦</span>
          <span>campus<span>bite</span></span>
        </a>
        <nav className="top-nav" aria-label="Primary navigation">
          {['Menu', 'My orders'].map((tab) => (
            <button
              className={activeTab === tab ? 'nav-link active' : 'nav-link'}
              key={tab}
              onClick={() => setActiveTab(tab)}
              type="button"
            >
              {tab}
            </button>
          ))}
        </nav>
        <div className="profile-actions">
          <button className="icon-button" onClick={() => setActiveTab('My orders')} type="button" aria-label="Go to my orders">
            ▤
          </button>
          <div className="avatar">{initials}</div>
          <span className="profile-name">{session.user.name}</span>
          <button className="logout-button" onClick={handleLogout} type="button">Log out</button>
        </div>
      </header>

      <section className="welcome-row">
        <div>
          <p className="eyebrow">{session.user.universityName} · TODAY</p>
          <h1>Welcome back, {firstName} <span aria-hidden="true">👋</span></h1>
          <p className="subheading">Order ahead for a faster, easier pickup.</p>
        </div>
        <button
          className="break-card cart-summary-button"
          onClick={() => document.getElementById('order-summary')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          type="button"
          aria-label={`Review cart, ${cartCount} items, total ${cartTotal} rupees`}
        >
          <div className="break-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 5h2l2.2 10.1a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 9H7" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
          </div>
          <div>
            <p className="break-label">YOUR CART</p>
            <strong>{cartCount} {cartCount === 1 ? 'item' : 'items'}</strong>
            <p className="break-meta">₹{cartTotal} total</p>
          </div>
          <span className="break-arrow" aria-hidden="true">→</span>
        </button>
        <button className="ai-trigger" onClick={() => openAiModal('recommendations')} type="button">
          <span className="ai-trigger-icon">✦</span>
          <span><strong>Ask CampusBite AI</strong><small>Find your next meal</small></span>
          <span className="break-arrow">→</span>
        </button>
      </section>

      {activeOrder && (
        <section className="status-banner" aria-label="Current order status">
          <div className="status-symbol">✓</div>
          <div>
            <strong>{orderStatusLabels[activeOrder.status] || activeOrder.status}</strong>
            <p>Order {activeOrder.id}</p>
          </div>
          <button className="text-button" onClick={() => setActiveTab('My orders')} type="button">Track order <span>→</span></button>
        </section>
      )}

      {activeTab === 'Menu' ? (
        <section className="content-grid">
          <div className="menu-column">
            <div className="section-heading">
              <div>
                <p className="eyebrow">CURATED FOR YOUR BREAK</p>
                <h2>What are you craving?</h2>
              </div>
              <button className="view-all" onClick={() => setActiveCategory('All items')} type="button">View all <span>→</span></button>
            </div>

            <div className="category-list" role="tablist" aria-label="Menu categories">
              {categories.map((category) => (
                <button
                  className={activeCategory === category ? 'category active' : 'category'}
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  role="tab"
                  type="button"
                >
                  {category}
                </button>
              ))}
            </div>

            <div className="menu-grid">
              {isLoadingMenu && <p role="status">Loading this cafeteria&apos;s menu…</p>}
              {menuError && <p className="login-error" role="alert">{menuError}</p>}
              {!isLoadingMenu && !menuError && visibleItems.length === 0 && (
                <p>No menu items are available for this cafeteria yet.</p>
              )}
              {visibleItems.map((item) => (
                <article className="food-card" key={item.id}>
                  <div className={`food-illustration ${item.color}`}>
                    <span className="food-emoji" role="img" aria-label={item.name}>{item.emoji}</span>
                    <span className="food-tag">{item.tag}</span>
                  </div>
                  <div className="food-details">
                    <div className="food-title-row">
                      <h3>{item.name}</h3>
                      <span className="food-time">◷ {item.time} min</span>
                    </div>
                    <p>{item.description}</p>
                    <div className="food-footer">
                      <strong>₹{item.price}</strong>
                      <button
                        className="add-button"
                        onClick={() => addToCart(item)}
                        disabled={(cart.find((cartItem) => cartItem.id === item.id)?.quantity || 0) >= 20}
                        type="button"
                      >
                        <span>+</span> Add
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <aside className="order-sidebar" id="order-summary">
            <div className="sidebar-heading">
              <h2>Your order</h2>
              <span className="cart-count">{cartCount || 0}</span>
            </div>
            {cart.length ? (
              <>
                <div className="cart-items">
                  {cart.map((item) => (
                    <div className="cart-item" key={item.id}>
                      <span className={`cart-emoji ${item.color}`}>{item.emoji}</span>
                      <div>
                        <strong>{item.name}</strong>
                        <p>Qty {item.quantity}</p>
                      </div>
                      <b>₹{item.price * item.quantity}</b>
                      <button
                        className="cart-remove"
                        aria-label={`Remove ${item.name} from cart`}
                        disabled={isCheckingOut}
                        onClick={() => removeFromCart(item.id)}
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <div className="order-total"><span>Total</span><strong>₹{cartTotal}</strong></div>
                <button className="checkout-button" disabled={isCheckingOut} onClick={placeOrder} type="button">
                  {isCheckingOut ? 'Placing order…' : 'Place order · pay at pickup'} <span>→</span>
                </button>
                {checkoutError && <p className="login-error" role="alert">{checkoutError}</p>}
              </>
            ) : (
              <div className="empty-order">
                <div className="empty-bowl">♨</div>
                <strong>Your order is empty</strong>
                <p>Add something delicious<br />to get started.</p>
              </div>
            )}
            <div className="pickup-note">
              <span>⌁</span>
              <p><strong>Skip the queue</strong><br />We’ll have it ready when you arrive.</p>
            </div>
          </aside>
        </section>
      ) : (
        <section className="orders-panel">
          <div className="section-heading">
            <div><p className="eyebrow">YOUR ACCOUNT</p><h2>My orders</h2></div>
            <button
              className="view-all"
              onClick={() => {
                setIsLoadingOrders(true)
                setOrdersRefreshKey((key) => key + 1)
              }}
              type="button"
            >
              Refresh orders
            </button>
          </div>
          {orderConfirmation && <p className="dashboard-message" role="status">{orderConfirmation}</p>}
          {ordersError && <p className="login-error" role="alert">{ordersError}</p>}
          <p className="dashboard-hint">Orders can be cancelled only while their status is Received.</p>
          {isLoadingOrders ? (
            <p className="dashboard-message" role="status">Loading your orders…</p>
          ) : orders.length > 0 ? (
            <div className="dashboard-list">
              {orders.map((order) => (
                <article className="dashboard-order" key={order.id}>
                  <div>
                    <strong>{order.id} · {orderStatusLabels[order.status] || order.status}</strong>
                    <p>{order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}</p>
                    <small>{new Date(order.createdAt).toLocaleString()}</small>
                  </div>
                  <div className="dashboard-row-actions">
                    <strong>₹{order.total}</strong>
                    {order.status === 'received' && (
                      <button
                        className="dashboard-danger"
                        disabled={Boolean(cancellingOrderId)}
                        onClick={() => cancelOrder(order.id)}
                        type="button"
                      >
                        {cancellingOrderId === order.id ? 'Cancelling…' : 'Cancel order'}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : !ordersError && (
            <div className="empty-order">
              <div className="empty-bowl">♨</div>
              <strong>No orders yet</strong>
              <p>Your placed orders will appear here.</p>
              <button className="checkout-button" onClick={() => setActiveTab('Menu')} type="button">Browse today&apos;s menu</button>
            </div>
          )}
        </section>
      )}

      <footer>
        <span>Made for fast cafeteria service</span>
        <span>{session.user.universityName} · Orders refresh automatically</span>
      </footer>

      {aiModal && (
        <div className="modal-backdrop" onMouseDown={closeAiModal}>
          <section className="ai-modal" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="ai-modal-title">
            <button className="modal-close" onClick={closeAiModal} type="button" aria-label="Close AI modal">×</button>
            <div className="ai-modal-heading">
              <span className="ai-spark">✦</span>
              <div>
                <p className="eyebrow">CAMPUS AI</p>
                <h2 id="ai-modal-title">
                  {aiModal === 'recommendations' && 'Find your perfect meal'}
                  {aiModal === 'prep-time' && 'Predict your pickup time'}
                  {aiModal === 'demand' && 'Forecast menu demand'}
                  {aiModal === 'sentiment' && 'Analyze student feedback'}
                </h2>
                <p>
                  {aiModal === 'recommendations' && 'Use your saved class schedule or set your available break to find meals that fit.'}
                  {aiModal === 'prep-time' && 'Get an estimate based on today’s kitchen load.'}
                  {aiModal === 'demand' && 'Estimate hourly demand for smarter ingredient planning.'}
                  {aiModal === 'sentiment' && 'Turn student comments into clear quality signals.'}
                </p>
              </div>
            </div>
            <div className="ai-switcher">
              <button className={aiModal === 'recommendations' ? 'active' : ''} onClick={() => openAiModal('recommendations')} type="button">Meal finder</button>
              <button className={aiModal === 'prep-time' ? 'active' : ''} onClick={() => openAiModal('prep-time')} type="button">Pickup estimate</button>
              <button className={aiModal === 'demand' ? 'active' : ''} onClick={() => openAiModal('demand')} type="button">Demand forecast</button>
              <button className={aiModal === 'sentiment' ? 'active' : ''} onClick={() => openAiModal('sentiment')} type="button">Feedback insight</button>
            </div>

            {aiModal === 'recommendations' ? (
              <form className="ai-form" onSubmit={getRecommendations}>
                {session.user.role === 'student' && (
                  <TimetableUpload session={session} onBreakDetected={handleBreakDetected} />
                )}
                <label htmlFor="break-minutes">Available time before your next class</label>
                <div className="range-row"><input id="break-minutes" type="range" min="5" max="60" step="5" value={recommendationForm.breakMinutes} onChange={(event) => setRecommendationForm({ ...recommendationForm, breakMinutes: event.target.value })} /><output>{recommendationForm.breakMinutes} min</output></div>
                <label htmlFor="ai-budget">Budget</label>
                <div className="input-prefix"><span>₹</span><input id="ai-budget" type="number" min="1" value={recommendationForm.budget} onChange={(event) => setRecommendationForm({ ...recommendationForm, budget: event.target.value })} /></div>
                <label htmlFor="nutrition-goal">Nutrition goal</label>
                <select id="nutrition-goal" value={recommendationForm.nutritionGoal} onChange={(event) => setRecommendationForm({ ...recommendationForm, nutritionGoal: event.target.value })}>
                  <option value="balanced">Balanced</option>
                  <option value="high">High nutrition</option>
                  <option value="low">Keep it light</option>
                </select>
                <button className="checkout-button" disabled={aiLoading} type="submit">{aiLoading ? 'Thinking…' : 'Find my meals'} <span>→</span></button>
              </form>
            ) : aiModal === 'prep-time' ? (
              <form className="ai-form" onSubmit={predictPrepTime}>
                <label htmlFor="prep-item">What are you ordering?</label>
                <select id="prep-item" value={prepForm.itemId} onChange={(event) => setPrepForm({ ...prepForm, itemId: event.target.value })}>
                  {menuItems.length === 0 && <option value="">No menu items available</option>}
                  {menuItems.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.time} min usual prep</option>)}
                </select>
                <label htmlFor="kitchen-load">Current kitchen load</label>
                <div className="range-row"><input id="kitchen-load" type="range" min="0" max="1" step="0.1" value={prepForm.kitchenLoad} onChange={(event) => setPrepForm({ ...prepForm, kitchenLoad: event.target.value })} /><output>{Math.round(prepForm.kitchenLoad * 100)}% busy</output></div>
                <button className="checkout-button" disabled={aiLoading || menuItems.length === 0} type="submit">{aiLoading ? 'Calculating…' : 'Estimate pickup time'} <span>→</span></button>
              </form>
            ) : aiModal === 'demand' ? (
              <form className="ai-form" onSubmit={predictDemand}>
                <label htmlFor="demand-item">Menu item</label>
                <select id="demand-item" value={demandForm.itemId} onChange={(event) => setDemandForm({ ...demandForm, itemId: event.target.value })}>
                  {menuItems.length === 0 && <option value="">No menu items available</option>}
                  {menuItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <label htmlFor="demand-hour">Hour of day</label>
                <div className="range-row"><input id="demand-hour" type="range" min="8" max="20" step="1" value={demandForm.hour} onChange={(event) => setDemandForm({ ...demandForm, hour: event.target.value })} /><output>{demandForm.hour}:00</output></div>
                <button className="checkout-button" disabled={aiLoading || menuItems.length === 0} type="submit">{aiLoading ? 'Forecasting…' : 'Forecast demand'} <span>→</span></button>
              </form>
            ) : (
              <form className="ai-form" onSubmit={analyzeFeedback}>
                <label htmlFor="feedback-text">Student feedback</label>
                <textarea id="feedback-text" value={feedbackText} onChange={(event) => setFeedbackText(event.target.value)} placeholder="Example: The paneer wrap was fresh, but the wait was too long." rows="4" required />
                <button className="checkout-button" disabled={aiLoading} type="submit">{aiLoading ? 'Analyzing…' : 'Analyze feedback'} <span>→</span></button>
              </form>
            )}

            {aiError && <p className="ai-error" role="alert">{aiError}</p>}
            {recommendations.length > 0 && (
              <div className="ai-results"><p className="ai-result-label">YOUR BEST MATCHES</p>{recommendations.map((recommendation) => {
                const item = menuItems.find((candidate) => String(candidate.id) === String(recommendation.item_id))
                return <div className="ai-result" key={recommendation.item_id}><span className={`cart-emoji ${item?.color || 'green'}`}>{item?.emoji || '🍽️'}</span><div><strong>{item?.name || recommendation.item_id}</strong><p>₹{recommendation.price} · {recommendation.prep_time} min prep</p></div><button className="add-button" disabled={!item || (cart.find((cartItem) => cartItem.id === item.id)?.quantity || 0) >= 20} onClick={() => item && addToCart(item)} type="button">{item ? 'Add' : 'Unavailable'}</button></div>
              })}</div>
            )}
            {prepTime !== null && <div className="prep-result"><span>◷</span><div><p className="ai-result-label">ESTIMATED PICKUP</p><strong>{prepTime} minutes</strong><p>We’ll keep your meal moving while you’re on the way.</p></div></div>}
            {demandForecast !== null && <div className="prep-result"><span>▥</span><div><p className="ai-result-label">EXPECTED DEMAND</p><strong>{demandForecast} orders</strong><p>Use this estimate to plan ingredients and kitchen staffing.</p></div></div>}
            {sentimentResult && <div className="sentiment-result"><p className="ai-result-label">FEEDBACK SIGNAL</p><strong className={`sentiment-${sentimentResult.sentiment}`}>{sentimentResult.sentiment}</strong><p>{Math.round(sentimentResult.confidence * 100)}% confidence</p></div>}
          </section>
        </div>
      )}
    </main>
  )
}

export default App
