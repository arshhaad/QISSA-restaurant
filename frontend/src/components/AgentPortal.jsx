import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  deliverAgentOrder,
  fetchAgentPortalMe,
  requestAgentOtp,
  updateAgentAvailability,
  verifyAgentOtp,
} from '../api/delivery'
import { validateIndianPhone } from '../utils/phone'

const AGENT_TOKEN_KEY = 'qissa_agent_token'

function formatDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return '—'
  }
}

function formatDateTime(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString([], {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}

function isTodayDate(iso) {
  if (!iso) return false
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return false
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

export default function AgentPortal() {
  const [token, setToken] = useState(() => localStorage.getItem(AGENT_TOKEN_KEY) || '')
  const [phoneInput, setPhoneInput] = useState('')
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [devOtp, setDevOtp] = useState('')
  const [agentNameHint, setAgentNameHint] = useState('')
  const [authStep, setAuthStep] = useState('phone') // 'phone' | 'otp'
  const [authError, setAuthError] = useState('')
  const [loading, setLoading] = useState(false)

  const [portalData, setPortalData] = useState(null)
  const [activeTab, setActiveTab] = useState('today') // 'today' | 'completed' | 'cancelled' | 'wallet' | 'reviews' | 'performance'
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [selectedOrderId, setSelectedOrderId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const [busyOrderId, setBusyOrderId] = useState(null)
  const [togglingAvailability, setTogglingAvailability] = useState(false)

  const loadPortal = useCallback(async (authToken) => {
    if (!authToken) return
    setActionError('')
    try {
      const data = await fetchAgentPortalMe(authToken)
      setPortalData(data)
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        localStorage.removeItem(AGENT_TOKEN_KEY)
        setToken('')
        setPortalData(null)
        setAuthError(err.message)
      } else {
        setActionError(err.message)
      }
    }
  }, [])

  useEffect(() => {
    const fav = document.getElementById('app-favicon')
    if (fav) fav.setAttribute('href', '/favicon-agent.svg?v=3')
    document.title = 'QISSA Agent — Delivery Portal'
    return () => {
      if (fav) fav.setAttribute('href', '/favicon.svg?v=3')
      document.title = 'QISSA Restaurant — Authentic Mandhi & Grill'
    }
  }, [])

  useEffect(() => {
    if (!token) return
    setLoading(true)
    loadPortal(token).finally(() => setLoading(false))
  }, [token, loadPortal])

  useEffect(() => {
    if (!token) return
    const timer = setInterval(() => {
      loadPortal(token)
    }, 10000)
    return () => clearInterval(timer)
  }, [token, loadPortal])

  async function handleRequestOtp(event) {
    event.preventDefault()
    setAuthError('')
    const check = validateIndianPhone(phoneInput)
    if (!check.valid) {
      setAuthError(check.error)
      return
    }
    setLoading(true)
    try {
      const res = await requestAgentOtp(check.normalized)
      setNormalizedPhone(res.phone_number)
      setDevOtp(res.dev_otp || '')
      setAgentNameHint(res.agent_name || '')
      setOtp('')
      setAuthStep('otp')
    } catch (err) {
      setAuthError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault()
    setAuthError('')
    if (!/^\d{6}$/.test(otp.trim())) {
      setAuthError('Enter the 6-digit OTP.')
      return
    }
    setLoading(true)
    try {
      const res = await verifyAgentOtp(normalizedPhone, otp.trim())
      localStorage.setItem(AGENT_TOKEN_KEY, res.access_token)
      setToken(res.access_token)
      setDevOtp('')
    } catch (err) {
      setAuthError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleLogout() {
    localStorage.removeItem(AGENT_TOKEN_KEY)
    setToken('')
    setPortalData(null)
    setPhoneInput('')
    setNormalizedPhone('')
    setOtp('')
    setDevOtp('')
    setAuthStep('phone')
    setAuthError('')
  }

  async function handleToggleAvailability() {
    if (!portalData?.agent || togglingAvailability) return
    setActionError('')
    setActionSuccess('')
    setTogglingAvailability(true)
    try {
      await updateAgentAvailability(token, !portalData.agent.is_available)
      await loadPortal(token)
      setActionSuccess(
        !portalData.agent.is_available
          ? 'You are now marked Available / Online for deliveries.'
          : 'You are now marked Offline.'
      )
    } catch (err) {
      setActionError(err.message)
    } finally {
      setTogglingAvailability(false)
    }
  }

  async function handleDeliverOrder(orderId) {
    setActionError('')
    setActionSuccess('')
    setBusyOrderId(orderId)
    try {
      const res = await deliverAgentOrder(token, orderId)
      const earn = res?.commission?.earning ?? portalData?.agent?.commission_per_order ?? 40
      setActionSuccess(
        `Order ${res?.order?.order_number || `#${orderId}`} marked Delivered! ₹${Number(earn).toFixed(2)} credited to wallet and customer notified.`
      )
      await loadPortal(token)
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusyOrderId(null)
    }
  }

  const orders = portalData?.orders || []
  const transactions = portalData?.transactions || []
  const reviews = portalData?.reviews || []
  const agent = portalData?.agent
  const perf = agent?.performance

  const todayOrders = useMemo(
    () => orders.filter((o) => isTodayDate(o.created_at)),
    [orders]
  )
  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'DELIVERED'),
    [orders]
  )
  const cancelledOrders = useMemo(
    () => orders.filter((o) => o.status === 'CANCELLED'),
    [orders]
  )
  const commissionTx = useMemo(
    () => transactions.filter((t) => t.tx_type === 'COMMISSION'),
    [transactions]
  )
  const payoutTx = useMemo(
    () => transactions.filter((t) => t.tx_type === 'PAYOUT'),
    [transactions]
  )
  const inspectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  )

  if (!token || !portalData) {
    return (
      <main className="auth-page agent-auth-page">
        <section className="auth-card">
          <header className="auth-header">
            <div className="auth-header-top">
              <div className="agent-brand-block">
                <span className="qissa-logo">QISSA</span>
                <span className="agent-portal-pill">AGENT</span>
              </div>
              <a href="/" className="link-btn">
                ← Customer Site
              </a>
            </div>
            <h1>Agent Portal Sign In</h1>
            <p className="subtitle">
              Sign in with your QISSA-registered Indian mobile number (+91).
            </p>
          </header>

          {authError && (
            <div className="alert error" role="alert">
              {authError}
            </div>
          )}

          {authStep === 'phone' && (
            <form onSubmit={handleRequestOtp} className="auth-form" noValidate>
              <label htmlFor="agent-phone-input" className="field-label">
                Registered Agent Mobile Number
              </label>
              <div className="phone-input-group">
                <span className="country-prefix" aria-hidden="true">
                  🇮🇳 +91
                </span>
                <input
                  id="agent-phone-input"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="9876543210"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value.replace(/\D/g, ''))
                    if (authError) setAuthError('')
                  }}
                  disabled={loading}
                />
              </div>
              <p className="helper-text">
                Must be registered by QISSA Admin before signing in.
              </p>
              <button type="submit" className="primary-btn full-width" disabled={loading}>
                {loading ? 'Sending OTP...' : 'Send Agent OTP'}
              </button>
            </form>
          )}

          {authStep === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="auth-form" noValidate>
              <p className="otp-sent-info">
                Welcome <strong>{agentNameHint || 'Agent'}</strong>! Enter the 6-digit OTP sent to{' '}
                <strong>{normalizedPhone}</strong>
              </p>

              {devOtp && (
                <div className="alert info">
                  Dev OTP: <strong>{devOtp}</strong>
                </div>
              )}

              <label htmlFor="agent-otp-input" className="field-label">
                One-Time Password
              </label>
              <input
                id="agent-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="• • • • • •"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ''))
                  if (authError) setAuthError('')
                }}
                disabled={loading}
              />

              <button type="submit" className="primary-btn full-width" disabled={loading}>
                {loading ? 'Verifying...' : 'Enter Delivery Dashboard'}
              </button>
              <button
                type="button"
                className="outline-btn full-width"
                onClick={() => {
                  setAuthStep('phone')
                  setAuthError('')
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

  const sidebarSections = [
    { id: 'today', label: "Today's Orders", count: todayOrders.length },
    { id: 'completed', label: 'Completed Orders', count: completedOrders.length },
    { id: 'cancelled', label: 'Cancelled Orders', count: cancelledOrders.length },
    { id: 'wallet', label: 'Agent Wallet', count: null },
    { id: 'reviews', label: 'Customer Reviews', count: reviews.length },
    { id: 'performance', label: 'Activity & Performance', count: null },
  ]
  const activeSectionTitle =
    sidebarSections.find((s) => s.id === activeTab)?.label || "Today's Orders"

  return (
    <div className="agent-shell">
      {sidebarOpen && (
        <div
          className="agent-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation (Mobile Drawer -> Desktop Fixed Sidebar) */}
      <aside
        className={`agent-sidebar ${sidebarOpen ? 'open' : ''}`}
        aria-label="Agent portal navigation"
      >
        <div className="agent-sidebar-head">
          <div className="agent-brand-block">
            <span className="qissa-logo">QISSA</span>
            <span className="agent-portal-pill">AGENT</span>
          </div>
          <button
            type="button"
            className="agent-sidebar-close"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            ✕
          </button>
        </div>

        <div className="agent-sidebar-profile">
          <strong className="agent-sidebar-name">{agent.name}</strong>
          <span className="agent-muted-sm">{agent.phone_number}</span>
          <span className={`agent-avail-chip ${agent.is_available ? 'online' : 'offline'}`}>
            <span className="availability-dot" />
            {agent.is_available ? 'Online' : 'Offline'}
          </span>
        </div>

        <div className="agent-sidebar-label">Navigation</div>
        <nav className="agent-sidebar-nav" role="tablist" aria-label="Agent sections">
          {sidebarSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={activeTab === sec.id}
              className={`agent-sidebar-btn ${activeTab === sec.id ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(sec.id)
                setSidebarOpen(false)
              }}
            >
              <span>{sec.label}</span>
              {sec.count !== null && <span className="agent-sidebar-count">{sec.count}</span>}
            </button>
          ))}
        </nav>

        <div className="agent-sidebar-footer">
          <button type="button" className="outline-btn small-btn full-width" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </aside>

      <div className="agent-content-wrap">
        {/* Top Navbar */}
        <header className="agent-topbar">
          <div className="agent-topbar-inner">
            <div className="agent-topbar-left">
              <button
                type="button"
                className="agent-sidebar-toggle"
                aria-label="Open navigation menu"
                onClick={() => setSidebarOpen(true)}
              >
                ☰
              </button>
              <h2 className="agent-topbar-title">{activeSectionTitle}</h2>
            </div>

            <div className="agent-topbar-right">
              <button
                type="button"
                className={`availability-toggle-btn ${agent.is_available ? 'online' : 'offline'}`}
                onClick={handleToggleAvailability}
                disabled={togglingAvailability || agent.is_blocked || !agent.is_active}
              >
                <span className="availability-dot" />
                {agent.is_available ? 'Available (Online)' : 'Offline'}
              </button>
              <button
                type="button"
                className="outline-btn small-btn"
                onClick={() => loadPortal(token)}
              >
                Refresh
              </button>
            </div>
          </div>
        </header>

        <main className="agent-main">
          {actionError && (
            <div className="alert error" role="alert">
              {actionError}
            </div>
          )}
          {actionSuccess && (
            <div className="alert success" role="status">
              {actionSuccess}
            </div>
          )}

          {/* A. Agent Dashboard Summary */}
          <section className="agent-hero-panel">
            <div className="agent-profile-row">
              <div>
                <p className="agent-eyebrow">Delivery Partner Dashboard</p>
                <h1 className="agent-name-title">{agent.name}</h1>
                <div className="agent-profile-meta">
                  <span>Phone: {agent.phone_number}</span>
                  {agent.vehicle_info && <span>· Vehicle: {agent.vehicle_info}</span>}
                  <span>· Joined: {formatDate(agent.joining_date)}</span>
                  <span>
                    · Commission: ₹{Number(agent.commission_per_order || 0).toFixed(2)}/delivery
                  </span>
                </div>
              </div>

              <div className="agent-status-badges">
                <span className={`agent-state-pill ${agent.is_available ? 'online' : 'offline'}`}>
                  {agent.is_available ? 'Available for Delivery' : 'Currently Offline'}
                </span>
                {(!agent.is_active || agent.is_blocked) && (
                  <span className="agent-state-pill blocked">
                    {agent.is_blocked ? 'Blocked by Admin' : 'Inactive Account'}
                  </span>
                )}
              </div>
            </div>

            <div className="agent-kpi-grid">
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Today&apos;s Assigned Orders</span>
                <strong className="agent-kpi-value">{perf?.today_assigned_orders ?? 0}</strong>
              </div>
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Today&apos;s Completed</span>
                <strong className="agent-kpi-value">{perf?.today_completed_orders ?? 0}</strong>
              </div>
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Wallet Balance</span>
                <strong className="agent-kpi-value">
                  ₹{Number(agent.wallet_balance || 0).toFixed(2)}
                </strong>
              </div>
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Average Rating</span>
                <strong className="agent-kpi-value">
                  {perf?.average_rating != null ? `${perf.average_rating} ★` : 'No ratings'}
                </strong>
              </div>
            </div>
          </section>

        {/* B & C. Today's Orders + Update Status (On the Way -> Delivered) */}
        {activeTab === 'today' && (
          <section className="agent-section-card">
            <div className="agent-section-header">
              <div>
                <h2>Today&apos;s Assigned Orders</h2>
                <p className="agent-muted">
                  View delivery details and mark orders &ldquo;On the Way&rdquo; as Delivered.
                </p>
              </div>
            </div>

            {todayOrders.length === 0 ? (
              <div className="empty-box">
                <p>No orders assigned to you today yet.</p>
              </div>
            ) : (
              <div className="agent-orders-grid">
                {todayOrders.map((order) => (
                  <article key={order.id} className="agent-order-card">
                    <div className="agent-order-top">
                      <div>
                        <strong className="agent-order-id">{order.order_number}</strong>
                        <span className="agent-muted-sm"> · {formatDateTime(order.created_at)}</span>
                      </div>
                      <span
                        className={`order-status-tag status-${String(order.status).toLowerCase()}`}
                      >
                        {String(order.status).replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="agent-order-customer">
                      <p>
                        <strong>Customer:</strong> {order.customer_name} ({order.customer_phone})
                      </p>
                      <p>
                        <strong>Delivery Address:</strong> {order.delivery_address}
                      </p>
                    </div>

                    <div className="agent-order-items-box">
                      <strong>Food Items ({order.items?.length || 0})</strong>
                      <ul>
                        {(order.items || []).map((item, idx) => (
                          <li key={item.id || idx}>
                            <span>
                              {item.quantity} × {item.dish_name}
                            </span>
                            <span>₹{(Number(item.unit_price || 0) * item.quantity).toFixed(2)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="agent-order-total-row">
                        <span>Order Total</span>
                        <strong>₹{Number(order.total_amount || 0).toFixed(2)}</strong>
                      </div>
                    </div>

                    <div className="agent-order-actions">
                      <button
                        type="button"
                        className="outline-btn small-btn"
                        onClick={() =>
                          setSelectedOrderId(selectedOrderId === order.id ? null : order.id)
                        }
                      >
                        {selectedOrderId === order.id ? 'Hide Details' : 'View Order Details'}
                      </button>

                      {order.status === 'ON_THE_WAY' && (
                        <button
                          type="button"
                          className="primary-btn small-btn"
                          disabled={busyOrderId === order.id}
                          onClick={() => handleDeliverOrder(order.id)}
                        >
                          {busyOrderId === order.id
                            ? 'Updating...'
                            : 'Mark as Delivered ✓'}
                        </button>
                      )}
                    </div>

                    {selectedOrderId === order.id && (
                      <div className="agent-expanded-detail">
                        <p>
                          <strong>Order ID:</strong> #{order.id} ({order.order_number})
                        </p>
                        <p>
                          <strong>Notes:</strong> {order.notes || 'None'}
                        </p>
                        <p>
                          <strong>Estimated Commission:</strong> ₹
                          {Number(
                            order.delivery_earning || agent.commission_per_order || 0
                          ).toFixed(2)}
                        </p>
                        {order.delivered_at && (
                          <p>
                            <strong>Delivered Time:</strong> {formatDateTime(order.delivered_at)}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {inspectedOrder && !todayOrders.some((o) => o.id === inspectedOrder.id) && (
              <div className="agent-expanded-detail">
                <h4>
                  Selected Order Details: {inspectedOrder.order_number}
                </h4>
                <p>
                  <strong>Customer:</strong> {inspectedOrder.customer_name} (
                  {inspectedOrder.customer_phone})
                </p>
                <p>
                  <strong>Address:</strong> {inspectedOrder.delivery_address}
                </p>
              </div>
            )}
          </section>
        )}

        {/* D. Completed Orders */}
        {activeTab === 'completed' && (
          <section className="agent-section-card">
            <h2>Completed Orders ({completedOrders.length})</h2>
            <p className="agent-muted">All successfully delivered orders and delivery earnings.</p>

            {completedOrders.length === 0 ? (
              <div className="empty-box">
                <p>No completed deliveries yet.</p>
              </div>
            ) : (
              <>
                <div className="agent-table-wrap agent-desktop-only">
                  <table className="agent-table">
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>Customer Details</th>
                        <th>Items</th>
                        <th>Delivered Date &amp; Time</th>
                        <th>Order Total</th>
                        <th>Delivery Earning</th>
                      </tr>
                    </thead>
                    <tbody>
                      {completedOrders.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <strong>{order.order_number}</strong>
                            <div className="agent-muted-sm">#{order.id}</div>
                          </td>
                          <td>
                            <div>{order.customer_name}</div>
                            <div className="agent-muted-sm">{order.customer_phone}</div>
                            <div className="agent-muted-sm">{order.delivery_address}</div>
                          </td>
                          <td>
                            {(order.items || [])
                              .map((i) => `${i.quantity}× ${i.dish_name}`)
                              .join(', ') || '—'}
                          </td>
                          <td>{formatDateTime(order.delivered_at || order.created_at)}</td>
                          <td>₹{Number(order.total_amount || 0).toFixed(2)}</td>
                          <td>
                            <strong className="earning-positive">
                              +₹{Number(order.delivery_earning || agent.commission_per_order || 0).toFixed(2)}
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="agent-mobile-list">
                  {completedOrders.map((order) => (
                    <article key={order.id} className="agent-mobile-row-card">
                      <div className="agent-mobile-row-top">
                        <div>
                          <strong>{order.order_number}</strong>
                          <div className="agent-muted-sm">
                            {formatDateTime(order.delivered_at || order.created_at)}
                          </div>
                        </div>
                        <strong className="earning-positive">
                          +₹{Number(order.delivery_earning || agent.commission_per_order || 0).toFixed(2)}
                        </strong>
                      </div>
                      <p className="agent-mobile-line">
                        <strong>Customer:</strong> {order.customer_name} ({order.customer_phone})
                      </p>
                      <p className="agent-mobile-line">
                        <strong>Address:</strong> {order.delivery_address}
                      </p>
                      <p className="agent-mobile-line">
                        <strong>Items:</strong>{' '}
                        {(order.items || []).map((i) => `${i.quantity}× ${i.dish_name}`).join(', ') ||
                          '—'}
                      </p>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {/* E. Cancelled Orders */}
        {activeTab === 'cancelled' && (
          <section className="agent-section-card">
            <h2>Cancelled Orders ({cancelledOrders.length})</h2>
            <p className="agent-muted">Assigned orders cancelled by admin or customer.</p>

            {cancelledOrders.length === 0 ? (
              <div className="empty-box">
                <p>No cancelled orders recorded.</p>
              </div>
            ) : (
              <>
                <div className="agent-table-wrap agent-desktop-only">
                  <table className="agent-table">
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>Customer</th>
                        <th>Cancellation Date</th>
                        <th>Cancelled By</th>
                        <th>Cancellation Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cancelledOrders.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <strong>{order.order_number}</strong>
                          </td>
                          <td>
                            <div>{order.customer_name}</div>
                            <div className="agent-muted-sm">{order.customer_phone}</div>
                          </td>
                          <td>{formatDateTime(order.cancelled_at || order.created_at)}</td>
                          <td>
                            <span className="order-status-tag status-cancelled">
                              {order.cancelled_by || 'ADMIN'}
                            </span>
                          </td>
                          <td>{order.cancellation_reason || 'No cancellation reason provided'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="agent-mobile-list">
                  {cancelledOrders.map((order) => (
                    <article key={order.id} className="agent-mobile-row-card">
                      <div className="agent-mobile-row-top">
                        <div>
                          <strong>{order.order_number}</strong>
                          <div className="agent-muted-sm">
                            {formatDateTime(order.cancelled_at || order.created_at)}
                          </div>
                        </div>
                        <span className="order-status-tag status-cancelled">
                          {order.cancelled_by || 'ADMIN'}
                        </span>
                      </div>
                      <p className="agent-mobile-line">
                        <strong>Customer:</strong> {order.customer_name} ({order.customer_phone})
                      </p>
                      <p className="agent-mobile-line">
                        <strong>Reason:</strong>{' '}
                        {order.cancellation_reason || 'No cancellation reason provided'}
                      </p>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {/* F. Agent Wallet */}
        {activeTab === 'wallet' && (
          <section className="agent-section-card">
            <h2>Agent Wallet</h2>
            <p className="agent-muted">
              Track your current wallet balance, delivery commissions, earnings, and payouts.
            </p>

            <div className="agent-kpi-grid wallet-kpi-grid">
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Current Wallet Balance</span>
                <strong className="agent-kpi-value">
                  ₹{Number(agent.wallet_balance || 0).toFixed(2)}
                </strong>
              </div>
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Total Earnings</span>
                <strong className="agent-kpi-value">
                  ₹{Number(agent.total_earnings || 0).toFixed(2)}
                </strong>
              </div>
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Delivery Commission Rate</span>
                <strong className="agent-kpi-value">
                  ₹{Number(agent.commission_per_order || 0).toFixed(2)} / order
                </strong>
              </div>
              <div className="agent-kpi-card">
                <span className="agent-kpi-label">Total Payouts Received</span>
                <strong className="agent-kpi-value">
                  ₹{Number(agent.total_payouts || 0).toFixed(2)}
                </strong>
              </div>
            </div>

            <div className="wallet-split-grid">
              <div>
                <h3>Completed Delivery Earnings ({commissionTx.length})</h3>
                {commissionTx.length === 0 ? (
                  <p className="agent-muted">No delivery commissions earned yet.</p>
                ) : (
                  <div className="agent-table-wrap">
                    <table className="agent-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Date</th>
                          <th>Earning</th>
                        </tr>
                      </thead>
                      <tbody>
                        {commissionTx.map((tx) => (
                          <tr key={tx.id}>
                            <td>{tx.order_number || `#${tx.order_id || '—'}`}</td>
                            <td>{formatDateTime(tx.created_at)}</td>
                            <td>
                              <strong className="earning-positive">
                                +₹{Number(tx.amount).toFixed(2)}
                              </strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h3>Payout History ({payoutTx.length})</h3>
                {payoutTx.length === 0 ? (
                  <p className="agent-muted">No payouts issued yet.</p>
                ) : (
                  <div className="agent-table-wrap">
                    <table className="agent-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Note</th>
                          <th>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payoutTx.map((tx) => (
                          <tr key={tx.id}>
                            <td>{formatDateTime(tx.created_at)}</td>
                            <td>{tx.description || 'Payout settled'}</td>
                            <td>
                              <strong>₹{Math.abs(Number(tx.amount)).toFixed(2)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <h3 className="wallet-history-heading">Full Transaction History ({transactions.length})</h3>
            {transactions.length === 0 ? (
              <p className="agent-muted">No wallet transactions recorded yet.</p>
            ) : (
              <>
                <div className="agent-table-wrap agent-desktop-only">
                  <table className="agent-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Order</th>
                        <th>Description</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td>{formatDateTime(tx.created_at)}</td>
                          <td>
                            <span className="order-status-tag">{tx.tx_type}</span>
                          </td>
                          <td>{tx.order_number || '—'}</td>
                          <td>{tx.description || '—'}</td>
                          <td>
                            <strong className={tx.amount >= 0 ? 'earning-positive' : ''}>
                              {tx.amount >= 0
                                ? `+₹${Number(tx.amount).toFixed(2)}`
                                : `-₹${Math.abs(Number(tx.amount)).toFixed(2)}`}
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="agent-mobile-list">
                  {transactions.map((tx) => (
                    <article key={tx.id} className="agent-mobile-row-card">
                      <div className="agent-mobile-row-top">
                        <span className="order-status-tag">{tx.tx_type}</span>
                        <strong className={tx.amount >= 0 ? 'earning-positive' : ''}>
                          {tx.amount >= 0
                            ? `+₹${Number(tx.amount).toFixed(2)}`
                            : `-₹${Math.abs(Number(tx.amount)).toFixed(2)}`}
                        </strong>
                      </div>
                      <p className="agent-mobile-line">
                        {tx.order_number ? `Order ${tx.order_number} · ` : ''}
                        {tx.description || 'Wallet entry'}
                      </p>
                      <span className="agent-muted-sm">{formatDateTime(tx.created_at)}</span>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {/* G. Customer Reviews */}
        {activeTab === 'reviews' && (
          <section className="agent-section-card">
            <div className="agent-section-header">
              <div>
                <h2>Customer Reviews ({reviews.length})</h2>
                <p className="agent-muted">
                  Average Customer Rating:{' '}
                  <strong>
                    {perf?.average_rating != null ? `${perf.average_rating} / 5 ★` : 'No reviews yet'}
                  </strong>
                </p>
              </div>
            </div>

            {reviews.length === 0 ? (
              <div className="empty-box">
                <p>No customer reviews received yet.</p>
              </div>
            ) : (
              <div className="agent-reviews-list">
                {reviews.map((rev) => (
                  <article key={rev.id} className="agent-review-item-card">
                    <div className="submitted-review-head">
                      <div>
                        <strong>{rev.customer_name}</strong>
                        <span className="agent-muted-sm">
                          {' '}
                          · Order {rev.order_number || `#${rev.order_id}`}
                        </span>
                      </div>
                      <span className="review-stars-display" aria-label={`${rev.rating} stars`}>
                        {'★'.repeat(rev.rating)}
                        {'☆'.repeat(Math.max(0, 5 - rev.rating))}
                      </span>
                    </div>
                    <p className="submitted-review-comment">{rev.comment}</p>
                    <span className="agent-muted-sm">Reviewed on {formatDateTime(rev.created_at)}</span>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* H. Agent Activity & Performance */}
        {activeTab === 'performance' && (() => {
          const dayLabel = (n) => `${n} ${n === 1 ? 'day' : 'days'}`
          const performanceRows = [
            {
              field: 'Joining Date',
              desc: 'Date the agent joined QISSA',
              value: formatDate(perf?.joining_date),
            },
            {
              field: 'Total Joined Days',
              desc: 'Days since joining',
              value: dayLabel(perf?.total_joined_days ?? 0),
            },
            {
              field: 'Active Days',
              desc: 'Days the agent worked',
              value: dayLabel(perf?.active_days ?? 0),
            },
            {
              field: 'Inactive Days',
              desc: 'Days the agent did not work',
              value: dayLabel(perf?.inactive_days ?? 0),
            },
            {
              field: 'Last Active Date',
              desc: 'Last working date',
              value: formatDate(perf?.last_active_date),
            },
            {
              field: 'Total Deliveries',
              desc: 'All completed deliveries',
              value: String(perf?.total_deliveries ?? 0),
            },
            {
              field: 'Total Cancelled Orders',
              desc: 'Cancelled assigned orders',
              value: String(perf?.total_cancelled ?? 0),
            },
            {
              field: 'Average Rating',
              desc: 'Average customer rating',
              value:
                perf?.average_rating != null
                  ? `${perf.average_rating} / 5 (${perf.review_count} reviews)`
                  : 'No ratings yet',
            },
          ]
          return (
            <section className="agent-section-card">
              <h2>Agent Activity &amp; Performance</h2>
              <p className="agent-muted">
                Complete activity summary since your joining date at QISSA.
              </p>

              <div className="agent-table-wrap agent-desktop-only">
                <table className="agent-table">
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Description</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {performanceRows.map((row) => (
                      <tr key={row.field}>
                        <td>
                          <strong>{row.field}</strong>
                        </td>
                        <td>{row.desc}</td>
                        <td>
                          <strong>{row.value}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="agent-perf-cards">
                {performanceRows.map((row) => (
                  <article key={row.field} className="agent-perf-card">
                    <span className="agent-perf-field">{row.field}</span>
                    <strong className="agent-perf-val">{row.value}</strong>
                    <span className="agent-muted-sm">{row.desc}</span>
                  </article>
                ))}
              </div>
            </section>
          )
        })()}
        </main>
      </div>
    </div>
  )
}
