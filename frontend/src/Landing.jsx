import './Landing.css'

const features = [
  {
    title: 'AI Ordering',
    description: 'Schedule-aware meal suggestions and pickup estimates help students plan around class.',
    icon: 'brain',
  },
  {
    title: 'Live Kitchen',
    description: 'Kitchen status updates keep customers and cafeteria teams in sync.',
    icon: 'clock',
  },
  {
    title: 'Order Ahead',
    description: 'Order in advance and collect your meal from the cafeteria when it is ready.',
    icon: 'qr',
  },
  {
    title: 'Partner Insights',
    description: 'Demand forecasting and order analytics help every cafeteria perform better.',
    icon: 'chart',
  },
]

const icons = {
  brain: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9.5 4.5A3.5 3.5 0 0 0 6 8v.2A3.8 3.8 0 0 0 3.5 12 3.8 3.8 0 0 0 7 15.8V17a3 3 0 0 0 5 2.2V4.8A3.2 3.2 0 0 0 9.5 4.5ZM14.5 4.5A3.5 3.5 0 0 1 18 8v.2a3.8 3.8 0 0 1 2.5 3.8A3.8 3.8 0 0 1 17 15.8V17a3 3 0 0 1-5 2.2V4.8a3.2 3.2 0 0 1 2.5-.3Z" />
      <path d="M8 9.5c1.5.2 2.5 1.2 2.5 2.5M16 9.5c-1.5.2-2.5 1.2-2.5 2.5M8 15.5c1.2-.1 2.1-.8 2.5-1.7M16 15.5c-1.2-.1-2.1-.8-2.5-1.7" />
    </svg>
  ),
  clock: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  qr: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm12 1h2v2h-2zm4-1h2v4h-2zm-4 6h2v2h-2zm4 0h2v2h-2z" />
    </svg>
  ),
  chart: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20V10m6 10V4m6 16v-7m4 7H2" />
    </svg>
  ),
}

export default function Landing({ onEnterApp }) {
  const enterApp = (role) => onEnterApp?.(role)

  return (
    <main className="landing-page">
      <div className="landing-glow" aria-hidden="true" />
      <div className="landing-shell">
        <nav className="landing-nav" aria-label="Landing navigation">
          <div className="landing-brand">
            <span className="landing-brand-mark" aria-hidden="true">✦</span>
            <span>CampusBite</span>
          </div>

          <div className="landing-nav-links">
            <button type="button" onClick={() => enterApp('student')}>Student Login</button>
            <button type="button" onClick={() => enterApp('kitchen')}>Kitchen Dashboard</button>
            <button className="landing-nav-admin" type="button" onClick={() => enterApp('admin')}>Cafeteria Partner</button>
            <button className="landing-nav-admin" type="button" onClick={() => enterApp('platform_admin')}>Owner Console</button>
          </div>
        </nav>

        <section className="landing-hero">
          <div className="landing-status">
            <span className="landing-badge-mark" aria-hidden="true">✦</span>
            CAMPUS FOOD, MADE SIMPLE
          </div>

          <h1>
            One Platform.
            <span>Every Cafeteria.</span>
          </h1>
          <p className="landing-subheadline">
            Give customers fast ordering, kitchens live order control,
            and cafeteria partners the tools to grow in one shared platform.
          </p>

          <div className="landing-actions">
            <button className="landing-primary" type="button" onClick={() => enterApp('student')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4v5c0 5-3.4 8.2-8 9-4.6-.8-8-4-8-9V7l8-4Zm-3 9 2 2 4-4" /></svg>
              Order Food
            </button>
            <button className="landing-secondary" type="button" onClick={() => enterApp('kitchen')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm-3-11 2 2 4-4" /></svg>
              Partner Login
            </button>
          </div>
        </section>

        <section className="landing-features" aria-labelledby="landing-features-title">
          <div className="landing-section-heading">
            <p>Built for food operations</p>
            <h2 id="landing-features-title">Every role moves smarter</h2>
          </div>

          <div className="landing-bento">
            {features.map((feature, index) => (
              <article className="landing-feature-card" key={feature.title}>
                <div className="landing-feature-top">
                  <span className="landing-feature-icon">{icons[feature.icon]}</span>
                  <span className="landing-feature-index">0{index + 1}</span>
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        <footer className="landing-footer">
          <span>CampusBite Platform</span>
          <span>Built for cafeteria teams</span>
        </footer>
      </div>
    </main>
  )
}
