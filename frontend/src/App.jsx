import { useEffect, useState } from 'react'
import { fetchCurrentUser, requestOtp, verifyOtp } from './api/auth'
import { fetchMenuCategories } from './api/menu'
import alfahamMandhiImg from './assets/alfaham-mandhi.jpg'
import mandhiPlatterImg from './assets/mandhi-platter.jpg'
import AgentPortal from './components/AgentPortal'
import HomePage, { QissaLogo } from './components/HomePage'
import { validateIndianPhone } from './utils/phone'
import './App.css'

const TOKEN_STORAGE_KEY = 'qissa_auth_token'

function App() {
  const isAgentPortal =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/agent')

  const [view, setView] = useState('landing') // 'landing' | 'login' | 'home'
  const [phoneInput, setPhoneInput] = useState('')
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [devOtp, setDevOtp] = useState('')
  const [authStep, setAuthStep] = useState('phone') // 'phone' | 'otp'
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [categories, setCategories] = useState([])
  const [menuError, setMenuError] = useState('')

  useEffect(() => {
    if (isAgentPortal) return
    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!savedToken) return

    setLoading(true)
    fetchCurrentUser(savedToken)
      .then((profile) => {
        setUser(profile)
        setView('home')
      })
      .catch((err) => {
        if (err?.status === 401) {
          localStorage.removeItem(TOKEN_STORAGE_KEY)
        } else {
          setError(err.message)
        }
      })
      .finally(() => setLoading(false))
  }, [isAgentPortal])

  useEffect(() => {
    if (isAgentPortal || view !== 'home') return

    function refreshMenu() {
      setMenuError('')
      fetchMenuCategories()
        .then((data) => setCategories(data))
        .catch((err) => setMenuError(err.message))
    }

    refreshMenu()
    window.addEventListener('focus', refreshMenu)
    return () => window.removeEventListener('focus', refreshMenu)
  }, [view])

  function openLogin() {
    setError('')
    setAuthStep('phone')
    setView('login')
  }

  async function handleRequestOtp(event) {
    event.preventDefault()
    setError('')

    const check = validateIndianPhone(phoneInput)
    if (!check.valid) {
      setError(check.error)
      return
    }

    setLoading(true)
    try {
      const res = await requestOtp(check.normalized)
      setNormalizedPhone(res.phone_number)
      setDevOtp(res.dev_otp || '')
      setOtp('')
      setAuthStep('otp')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault()
    setError('')

    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit OTP.')
      return
    }

    setLoading(true)
    try {
      const res = await verifyOtp(normalizedPhone, otp.trim())
      localStorage.setItem(TOKEN_STORAGE_KEY, res.access_token)
      setUser(res.user)
      setDevOtp('')
      setView('home')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    setUser(null)
    setCategories([])
    setPhoneInput('')
    setNormalizedPhone('')
    setOtp('')
    setDevOtp('')
    setError('')
    setAuthStep('phone')
    setView('landing')
  }

  if (isAgentPortal) {
    return <AgentPortal />
  }

  if (view === 'landing') {
    return (
      <main className="landing-page">
        <header className="landing-nav">
          <QissaLogo />
          <button type="button" className="primary-btn nav-login-btn" onClick={openLogin}>
            Login
          </button>
        </header>

        <section className="landing-hero">
          <span className="pill-badge">THE TASTE OF ARABIA</span>
          <h1>Every Piece Tells a Story.</h1>
          <p className="hero-description">
            Experience smoky Alfaham, fragrant saffron Mandhi, and hand-crafted grills. Sign in
            effortlessly with your Indian mobile number to explore our menu.
          </p>

          <div className="hero-actions">
            <button type="button" className="primary-btn hero-cta" onClick={openLogin}>
              Login with Phone →
            </button>
          </div>

          <div className="mandhi-gallery" aria-label="Signature Mandhi dishes">
            <figure className="mandhi-card">
              <img
                src={mandhiPlatterImg}
                alt="Signature Chicken Mandhi platter with saffron rice and salata"
              />
              <figcaption>
                <span className="mandhi-card-title">Signature Chicken Mandhi</span>
                <span className="mandhi-card-sub">
                  Saffron basmati rice, slow-roasted spiced chicken &amp; salata
                </span>
              </figcaption>
            </figure>

            <figure className="mandhi-card">
              <img
                src={alfahamMandhiImg}
                alt="Charcoal-grilled Alfaham and Mutton Mandhi on saffron rice"
              />
              <figcaption>
                <span className="mandhi-card-title">Alfaham &amp; Mutton Mandhi</span>
                <span className="mandhi-card-sub">
                  Charcoal-grilled cuts, roasted nuts &amp; aromatic spices
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        <footer className="landing-footer">
          <span>With us, QISSA</span>
        </footer>
      </main>
    )
  }

  if (view === 'home' && user) {
    return (
      <HomePage
        user={user}
        categories={categories}
        menuError={menuError}
        onLogout={handleLogout}
      />
    )
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <header className="auth-header">
          <div className="auth-header-top">
            <QissaLogo />
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setError('')
                setView('landing')
              }}
            >
              ← Back
            </button>
          </div>
          <h1>Sign in with Phone</h1>
          <p className="subtitle">Indian mobile numbers (+91) only</p>
        </header>

        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}

        {authStep === 'phone' && (
          <form onSubmit={handleRequestOtp} className="auth-form" noValidate>
            <label htmlFor="phone-input" className="field-label">
              Mobile Number
            </label>
            <div className="phone-input-group">
              <span className="country-prefix" aria-hidden="true">
                🇮🇳 +91
              </span>
              <input
                id="phone-input"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="98765 43210"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value)
                  if (error) setError('')
                }}
                disabled={loading}
              />
            </div>
            <p className="helper-text">Must be a 10-digit number starting with 6, 7, 8, or 9.</p>
            <button type="submit" className="primary-btn full-width" disabled={loading}>
              {loading ? 'Sending OTP...' : 'Send OTP'}
            </button>
          </form>
        )}

        {authStep === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="auth-form" noValidate>
            <p className="otp-sent-info">
              Enter the 6-digit OTP sent to <strong>{normalizedPhone}</strong>
            </p>

            {devOtp && (
              <div className="alert info">
                Dev OTP: <strong>{devOtp}</strong>
              </div>
            )}

            <label htmlFor="otp-input" className="field-label">
              One-Time Password
            </label>
            <input
              id="otp-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="• • • • • •"
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, ''))
                if (error) setError('')
              }}
              disabled={loading}
            />

            <button type="submit" className="primary-btn full-width" disabled={loading}>
              {loading ? 'Verifying...' : 'Verify & Continue'}
            </button>
            <button
              type="button"
              className="outline-btn full-width"
              onClick={() => {
                setAuthStep('phone')
                setError('')
                setOtp('')
              }}
              disabled={loading}
            >
              Change Phone Number
            </button>
          </form>
        )}
      </section>
    </main>
  )
}

export default App
