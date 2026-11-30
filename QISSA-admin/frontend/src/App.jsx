import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  adminLogin,
  assignOrderToAgent,
  createCategory,
  createFoodItem,
  deleteCategory,
  deleteCustomer,
  deleteFoodItem,
  fetchAdminMe,
  fetchCategories,
  fetchCustomers,
  fetchDeliveryAgents,
  fetchFoodItems,
  fetchOrders,
  fetchSalesReport,
  updateCategory,
  updateCustomer,
  updateFoodItem,
  updateOrderStatus,
} from './api/admin'
import DeliveryAgentsSection from './components/DeliveryAgentsSection'
import './App.css'

const TOKEN_KEY = 'qissa_admin_token'
const ORDER_PIPELINE = ['PENDING', 'PREPARING', 'READY', 'ON_THE_WAY', 'DELIVERED']
const ORDER_FLOW = {
  PENDING: {
    label: 'Pending',
    next: 'PREPARING',
    nextLabel: 'Start Preparing →',
    canBackToPreparing: false,
  },
  PREPARING: {
    label: 'Preparing',
    next: 'READY',
    nextLabel: 'Mark Ready →',
    canBackToPreparing: false,
  },
  READY: {
    label: 'Ready',
    next: 'ON_THE_WAY',
    nextLabel: 'Dispatch (On The Way) →',
    canBackToPreparing: true,
  },
  ON_THE_WAY: {
    label: 'On The Way',
    next: 'DELIVERED',
    nextLabel: 'Mark Delivered ✓',
    canBackToPreparing: true,
  },
  DELIVERED: {
    label: 'Delivered',
    next: null,
    nextLabel: '',
    canBackToPreparing: false,
  },
  CANCELLED: {
    label: 'Cancelled',
    next: null,
    nextLabel: '',
    canBackToPreparing: false,
  },
}

const SIDEBAR_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'orders', label: 'Customer Orders' },
  { id: 'categories', label: 'Menu Categories' },
  { id: 'items', label: 'Food Items' },
  { id: 'customers', label: 'Customers' },
  { id: 'delivery', label: 'Delivery Agents' },
  { id: 'sales', label: 'Sale Report' },
]

function readAndCompressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image file.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => resolve(String(reader.result || ''))
      img.onload = () => {
        const maxSide = 640
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(String(reader.result || ''))
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

function ImagePickerField({ images = [], onChange, label = 'Images', maxImages = 3 }) {
  const [urlInput, setUrlInput] = useState('')
  const currentList = Array.isArray(images) ? images : []
  const remaining = Math.max(0, maxImages - currentList.length)

  async function handleFilesSelect(e) {
    const files = Array.from(e.target.files || []).slice(0, remaining)
    if (files.length === 0) return
    try {
      const encoded = await Promise.all(files.map((f) => readAndCompressImage(f)))
      const merged = [...currentList, ...encoded.filter(Boolean)].slice(0, maxImages)
      onChange(merged)
    } catch {
      // ignore invalid file
    }
    e.target.value = ''
  }

  function handleAddUrl() {
    const trimmed = urlInput.trim()
    if (!trimmed || currentList.length >= maxImages) return
    onChange([...currentList, trimmed].slice(0, maxImages))
    setUrlInput('')
  }

  function handleRemoveAt(idx) {
    onChange(currentList.filter((_, i) => i !== idx))
  }

  return (
    <div className="image-upload-box">
      <div className="image-box-header">
        <span>
          {label} ({currentList.length}/{maxImages})
        </span>
        <span className="muted-inline">Max {maxImages} images</span>
      </div>

      <div className="image-upload-controls">
        <label className={`file-upload-btn ${remaining === 0 ? 'disabled' : ''}`}>
          {remaining === 0 ? `Max ${maxImages} Reached` : '+ Upload Image(s)'}
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={remaining === 0}
            onChange={handleFilesSelect}
          />
        </label>
        {currentList.length > 0 && (
          <button
            type="button"
            className="outline-btn small-btn"
            onClick={() => onChange([])}
          >
            Clear All
          </button>
        )}
      </div>

      <div className="image-url-add-row">
        <input
          type="text"
          placeholder="Or paste image URL (https://...)"
          value={urlInput}
          disabled={remaining === 0}
          onChange={(e) => setUrlInput(e.target.value)}
        />
        <button
          type="button"
          className="outline-btn small-btn"
          disabled={!urlInput.trim() || remaining === 0}
          onClick={handleAddUrl}
        >
          Add
        </button>
      </div>

      {currentList.length > 0 && (
        <div className="image-preview-grid">
          {currentList.map((src, idx) => (
            <div key={`${idx}-${src.slice(0, 24)}`} className="image-preview-tile">
              <img src={src} alt={`Preview ${idx + 1}`} className="image-preview-img" />
              {idx === 0 && <span className="primary-img-tag">Primary</span>}
              <button
                type="button"
                className="remove-img-chip"
                aria-label={`Remove image ${idx + 1}`}
                onClick={() => handleRemoveAt(idx)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function QissaLogo() {
  return (
    <div className="brand-row">
      <span className="qissa-logo">QISSA</span>
      <span className="admin-pill">ADMIN</span>
    </div>
  )
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '')
  const [adminUser, setAdminUser] = useState(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [loading, setLoading] = useState(false)

  const [activeTab, setActiveTab] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [selectedFoodCategoryId, setSelectedFoodCategoryId] = useState('all')
  const [orderDateFilter, setOrderDateFilter] = useState('all') // 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom'
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')

  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [orders, setOrders] = useState([])
  const [customers, setCustomers] = useState([])
  const [deliveryAgents, setDeliveryAgents] = useState([])
  const [salesReport, setSalesReport] = useState(null)
  const [actionError, setActionError] = useState('')

  // Popup modals
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [categoryForm, setCategoryForm] = useState({
    id: null,
    name: '',
    description: '',
    images: [],
  })

  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [itemForm, setItemForm] = useState({
    id: null,
    name: '',
    description: '',
    category: '',
    price: '',
    images: [],
    is_veg: false,
    is_available: true,
  })

  const filteredOrders = useMemo(() => {
    if (orderDateFilter === 'all') return orders

    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const startOfYesterday = new Date(startOfToday)
    startOfYesterday.setDate(startOfYesterday.getDate() - 1)
    const dayOfWeek = (now.getDay() + 6) % 7 // Monday = 0
    const startOfWeek = new Date(startOfToday)
    startOfWeek.setDate(startOfWeek.getDate() - dayOfWeek)
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    return orders.filter((order) => {
      if (!order.created_at) return false
      const d = new Date(order.created_at)
      if (Number.isNaN(d.getTime())) return false
      const orderDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())

      if (orderDateFilter === 'today') {
        return orderDay.getTime() === startOfToday.getTime()
      }
      if (orderDateFilter === 'yesterday') {
        return orderDay.getTime() === startOfYesterday.getTime()
      }
      if (orderDateFilter === 'week') {
        return orderDay >= startOfWeek && orderDay <= startOfToday
      }
      if (orderDateFilter === 'month') {
        return orderDay >= startOfMonth && orderDay <= startOfToday
      }
      if (orderDateFilter === 'custom') {
        const y = d.getFullYear()
        const m = String(d.getMonth() + 1).padStart(2, '0')
        const day = String(d.getDate()).padStart(2, '0')
        const dayKey = `${y}-${m}-${day}`
        if (customStartDate && customEndDate) {
          return dayKey >= customStartDate && dayKey <= customEndDate
        }
        if (customStartDate) return dayKey === customStartDate
        if (customEndDate) return dayKey <= customEndDate
        return true
      }
      return true
    })
  }, [orders, orderDateFilter, customStartDate, customEndDate])

  const filteredOrdersRevenue = useMemo(
    () =>
      filteredOrders
        .filter((o) => o.status !== 'CANCELLED')
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    [filteredOrders]
  )

  useEffect(() => {
    if (!window.location.pathname.startsWith('/QISSA')) {
      window.history.replaceState(null, '', '/QISSA')
    }
  }, [])

  const loadDashboardData = useCallback(async (authToken) => {
    setActionError('')
    try {
      const [cats, foodItems, orderList, customerList, report, agentList] = await Promise.all([
        fetchCategories(authToken),
        fetchFoodItems(authToken),
        fetchOrders(authToken),
        fetchCustomers(authToken),
        fetchSalesReport(authToken),
        fetchDeliveryAgents(authToken).catch(() => []),
      ])
      setCategories(cats)
      setItems(foodItems)
      setOrders(orderList)
      setCustomers(customerList)
      setSalesReport(report)
      setDeliveryAgents(agentList || [])
    } catch (err) {
      setActionError(err.message)
    }
  }, [])

  useEffect(() => {
    if (!token) return
    setLoading(true)
    fetchAdminMe(token)
      .then((user) => {
        setAdminUser(user)
        return loadDashboardData(token)
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY)
        setToken('')
        setAdminUser(null)
      })
      .finally(() => setLoading(false))
  }, [token, loadDashboardData])

  async function handleLogin(event) {
    event.preventDefault()
    setAuthError('')
    setLoading(true)
    try {
      const res = await adminLogin(username, password)
      localStorage.setItem(TOKEN_KEY, res.token)
      setToken(res.token)
      setAdminUser(res.user)
    } catch (err) {
      setAuthError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY)
    setToken('')
    setAdminUser(null)
    setUsername('')
    setPassword('')
  }

  // Category modal handlers
  function openAddCategoryModal() {
    setCategoryForm({ id: null, name: '', description: '', images: [] })
    setCategoryModalOpen(true)
  }

  function openEditCategoryModal(cat) {
    const initialImages =
      Array.isArray(cat.images) && cat.images.length > 0
        ? cat.images
        : cat.image_url
          ? [cat.image_url]
          : []
    setCategoryForm({
      id: cat.id,
      name: cat.name,
      description: cat.description || '',
      images: initialImages.slice(0, 3),
    })
    setCategoryModalOpen(true)
  }

  async function handleSaveCategory(e) {
    e.preventDefault()
    if (!categoryForm.name.trim()) return
    setActionError('')
    const cleanedImages = (categoryForm.images || []).slice(0, 3)
    const payload = {
      name: categoryForm.name.trim(),
      description: (categoryForm.description || '').trim(),
      images: cleanedImages,
      image_url: cleanedImages[0] || '',
    }
    try {
      if (categoryForm.id) {
        await updateCategory(token, categoryForm.id, payload)
      } else {
        await createCategory(token, payload)
      }
      setCategoryForm({ id: null, name: '', description: '', images: [] })
      setCategoryModalOpen(false)
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  async function handleDeleteCategory(id) {
    setActionError('')
    try {
      await deleteCategory(token, id)
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  // Food item modal handlers
  function openAddItemModal(preselectedCategoryId = null) {
    const defaultCat =
      preselectedCategoryId && preselectedCategoryId !== 'all'
        ? String(preselectedCategoryId)
        : categories[0]
          ? String(categories[0].id)
          : ''
    setItemForm({
      id: null,
      name: '',
      description: '',
      category: defaultCat,
      price: '',
      images: [],
      is_veg: false,
      is_available: true,
    })
    setItemModalOpen(true)
  }

  function openEditItemModal(item) {
    const initialImages =
      Array.isArray(item.images) && item.images.length > 0
        ? item.images
        : item.image_url
          ? [item.image_url]
          : []
    setItemForm({
      id: item.id,
      name: item.name,
      description: item.description || '',
      category: String(item.category),
      price: String(item.price),
      images: initialImages.slice(0, 3),
      is_veg: item.is_veg,
      is_available: item.is_available,
    })
    setItemModalOpen(true)
  }

  async function handleSaveItem(e) {
    e.preventDefault()
    if (!itemForm.name.trim() || !itemForm.category) return
    setActionError('')
    const cleanedImages = (itemForm.images || []).slice(0, 3)
    const payload = {
      name: itemForm.name.trim(),
      description: (itemForm.description || '').trim(),
      category: Number(itemForm.category),
      price: Number(itemForm.price || 0),
      images: cleanedImages,
      image_url: cleanedImages[0] || '',
      is_veg: itemForm.is_veg,
      is_available: itemForm.is_available,
    }
    try {
      if (itemForm.id) {
        await updateFoodItem(token, itemForm.id, payload)
      } else {
        await createFoodItem(token, payload)
      }
      setItemModalOpen(false)
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  async function handleDeleteItem(id) {
    setActionError('')
    try {
      await deleteFoodItem(token, id)
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  // Order handlers
  async function handleOrderStatusChange(orderId, newStatus) {
    setActionError('')
    try {
      let extra = {}
      if (newStatus === 'CANCELLED') {
        const reason = window.prompt('Reason for cancelling this order:', 'Cancelled by admin')
        if (reason === null) return
        extra = {
          cancelled_by: 'ADMIN',
          cancellation_reason: reason.trim() || 'Cancelled by admin',
        }
      }
      await updateOrderStatus(token, orderId, newStatus, extra)
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  async function handleAssignOrderAgent(orderId, deliveryAgentId) {
    setActionError('')
    try {
      await assignOrderToAgent(token, orderId, deliveryAgentId ? Number(deliveryAgentId) : null)
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  // Customer handlers
  async function handleToggleBlockCustomer(cust) {
    setActionError('')
    try {
      await updateCustomer(token, cust.id, { is_active: !cust.is_active })
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  async function handleDeleteCustomer(id) {
    setActionError('')
    try {
      await deleteCustomer(token, id)
      await loadDashboardData(token)
    } catch (err) {
      setActionError(err.message)
    }
  }

  if (!adminUser) {
    return (
      <main className="admin-auth-page">
        <section className="admin-auth-card">
          <QissaLogo />
          <h1>Owner Sign In</h1>
          <p className="muted">Log in with your Django Admin credentials at /QISSA</p>

          {authError && (
            <div className="alert error" role="alert">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="stack-form">
            <label>
              <span>Username</span>
              <input
                type="text"
                placeholder="admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </label>
            <label>
              <span>Password</span>
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <button type="submit" className="primary-btn full-width" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In to /QISSA'}
            </button>
          </form>

          <div className="django-link-box">
            <span>Native Django Admin:</span>
            <a href="http://127.0.0.1:8005/QISSA/" target="_blank" rel="noreferrer">
              Open /QISSA/ →
            </a>
          </div>
        </section>
      </main>
    )
  }

  const activeTitle = SIDEBAR_ITEMS.find((s) => s.id === activeTab)?.label || 'Dashboard'

  return (
    <div className="admin-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar starting with QISSA brand logo */}
      <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Admin sidebar">
        <div className="sidebar-brand">
          <QissaLogo />
        </div>

        <div className="sidebar-label">Navigation</div>
        <nav className="sidebar-nav">
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(item.id)
                setSidebarOpen(false)
              }}
            >
              <span>{item.label}</span>
              {item.id === 'orders' && <span className="sidebar-count">{orders.length}</span>}
              {item.id === 'delivery' && (
                <span className="sidebar-count">{deliveryAgents.length}</span>
              )}
            </button>
          ))}
        </nav>
      </aside>

      <div className="admin-content-wrap">
        <header className="admin-navbar">
          <div className="admin-navbar-inner">
            <div className="admin-nav-left">
              <button
                type="button"
                className="sidebar-toggle"
                aria-label="Toggle sidebar"
                onClick={() => setSidebarOpen((o) => !o)}
              >
                ☰
              </button>
              <h1 className="topbar-title">{activeTitle}</h1>
            </div>

            <div className="admin-nav-right">
              <button
                type="button"
                className="door-logout-btn"
                title={`Sign out (${adminUser.username})`}
                aria-label="Log out"
                onClick={() => setLogoutConfirmOpen(true)}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M13 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7" />
                  <path d="M10 12h10" />
                  <path d="m17 8 4 4-4 4" />
                </svg>
              </button>
            </div>
          </div>
        </header>

        <main className="admin-main">
          {actionError && (
            <div className="alert error" role="alert">
              {actionError}
            </div>
          )}

          {/* 1. Dashboard: Recent Orders + Per Day Sale Count & Price */}
          {activeTab === 'dashboard' && (
            <div className="reports-stack">
              <section className="panel">
                <h2>Per Day Sales &amp; Overview</h2>
                <div className="kpi-grid">
                  <div className="kpi-card">
                    <span className="kpi-label">Today&apos;s Sale Count</span>
                    <strong className="kpi-value">
                      {salesReport?.today_orders_count ?? 0}
                    </strong>
                  </div>
                  <div className="kpi-card">
                    <span className="kpi-label">Today&apos;s Sale Price</span>
                    <strong className="kpi-value">
                      ₹{(salesReport?.today_revenue ?? 0).toFixed(2)}
                    </strong>
                  </div>
                  <div className="kpi-card">
                    <span className="kpi-label">Total Orders</span>
                    <strong className="kpi-value">{salesReport?.total_orders ?? 0}</strong>
                  </div>
                  <div className="kpi-card">
                    <span className="kpi-label">Total Revenue</span>
                    <strong className="kpi-value">
                      ₹{(salesReport?.total_revenue ?? 0).toFixed(2)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    className="kpi-card kpi-card-clickable"
                    onClick={() => setActiveTab('delivery')}
                    title="Open Delivery Agents"
                  >
                    <span className="kpi-label">Delivery Agents</span>
                    <strong className="kpi-value">{deliveryAgents.length}</strong>
                    <span className="kpi-sub">
                      {deliveryAgents.filter((a) => a.is_active && !a.is_blocked && a.is_available).length}{' '}
                      online ·{' '}
                      {deliveryAgents.filter((a) => a.is_active && !a.is_blocked).length} active
                    </span>
                  </button>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header-row">
                  <h2>Recent Orders</h2>
                  <button
                    type="button"
                    className="outline-btn small-btn"
                    onClick={() => setActiveTab('orders')}
                  >
                    Manage All Orders →
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Customer</th>
                        <th>Items</th>
                        <th>Price</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 5).map((order) => (
                        <tr key={order.id}>
                          <td>
                            <strong>{order.order_number}</strong>
                          </td>
                          <td>{order.customer_name}</td>
                          <td>{order.items_summary}</td>
                          <td>₹{order.total_amount}</td>
                          <td>
                            <span className="status-pill">{order.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* 2. Customer Orders + Date Filters + Cancel Order */}
          {activeTab === 'orders' && (
            <section className="panel">
              <div className="panel-header-row">
                <div>
                  <h2>Customer Orders</h2>
                  <p className="muted">
                    Showing {filteredOrders.length}{' '}
                    {filteredOrders.length === 1 ? 'order' : 'orders'} · Revenue ₹
                    {filteredOrdersRevenue.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="orders-filter-bar">
                <div className="category-filter-pills" role="group" aria-label="Filter orders by date">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'today', label: 'Today' },
                    { key: 'yesterday', label: 'Yesterday' },
                    { key: 'week', label: 'This Week' },
                    { key: 'month', label: 'This Month' },
                    { key: 'custom', label: 'Custom Date' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`cat-pill ${orderDateFilter === opt.key ? 'active' : ''}`}
                      onClick={() => setOrderDateFilter(opt.key)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {orderDateFilter === 'custom' && (
                  <div className="custom-date-row">
                    <label>
                      <span>From</span>
                      <input
                        type="date"
                        value={customStartDate}
                        onChange={(e) => setCustomStartDate(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>To</span>
                      <input
                        type="date"
                        value={customEndDate}
                        onChange={(e) => setCustomEndDate(e.target.value)}
                      />
                    </label>
                    {(customStartDate || customEndDate) && (
                      <button
                        type="button"
                        className="outline-btn small-btn"
                        onClick={() => {
                          setCustomStartDate('')
                          setCustomEndDate('')
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>

              {filteredOrders.length === 0 ? (
                <p className="muted">No orders found for the selected date filter.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>Items</th>
                        <th>Total</th>
                        <th>Delivery Agent</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((order) => {
                        const flow = ORDER_FLOW[order.status] || ORDER_FLOW.PENDING
                        const stepIdx = ORDER_PIPELINE.indexOf(order.status)
                        const isFinal = order.status === 'DELIVERED' || order.status === 'CANCELLED'
                        return (
                        <tr key={order.id}>
                          <td>
                            <strong>{order.order_number}</strong>
                          </td>
                          <td>
                            <span className="muted-inline">
                              {order.created_at
                                ? new Date(order.created_at).toLocaleDateString('en-GB')
                                : '—'}
                            </span>
                          </td>
                          <td>
                            <div>{order.customer_name}</div>
                            <span className="muted-inline">{order.customer_phone}</span>
                          </td>
                          <td>{order.items_summary}</td>
                          <td>₹{order.total_amount}</td>
                          <td>
                            {isFinal ? (
                              <span className="muted-inline">
                                {order.delivery_agent_name || 'Unassigned'}
                              </span>
                            ) : (
                              <select
                                className="agent-assign-select"
                                aria-label={`Assign delivery agent for ${order.order_number}`}
                                value={order.delivery_agent_id || ''}
                                onChange={(e) => handleAssignOrderAgent(order.id, e.target.value)}
                              >
                                <option value="">Unassigned</option>
                                {deliveryAgents
                                  .filter((a) => a.is_active && !a.is_blocked)
                                  .map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.name} ({a.is_available ? 'Online' : 'Offline'})
                                    </option>
                                  ))}
                              </select>
                            )}
                          </td>
                          <td>
                            <div className="order-status-cell">
                              <span
                                className={`order-badge status-${order.status.toLowerCase()}`}
                              >
                                {flow.label}
                              </span>
                              {order.status !== 'CANCELLED' && (
                                <div className="order-mini-steps" aria-label="Order step progress">
                                  {ORDER_PIPELINE.map((st, idx) => (
                                    <span
                                      key={st}
                                      className={`mini-step-bar ${idx <= stepIdx ? 'done' : ''}`}
                                      title={st.replace(/_/g, ' ')}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="order-step-actions">
                              {flow.next && (
                                <button
                                  type="button"
                                  className={`step-next-btn next-${flow.next.toLowerCase()}`}
                                  onClick={() => handleOrderStatusChange(order.id, flow.next)}
                                >
                                  {flow.nextLabel}
                                </button>
                              )}
                              {flow.canBackToPreparing && (
                                <button
                                  type="button"
                                  className="step-back-btn"
                                  onClick={() => handleOrderStatusChange(order.id, 'PREPARING')}
                                >
                                  ↩ Back to Preparing
                                </button>
                              )}
                              {!isFinal ? (
                                <button
                                  type="button"
                                  className="danger-btn"
                                  onClick={() => handleOrderStatusChange(order.id, 'CANCELLED')}
                                >
                                  Cancel Order
                                </button>
                              ) : (
                                <span className="muted-inline">
                                  {order.status === 'DELIVERED' ? '✓ Completed' : 'Cancelled'}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 3. Menu List Category with Popup Add Category */}
          {activeTab === 'categories' && (
            <section className="panel">
              <div className="panel-header-row">
                <div>
                  <h2>Menu Categories</h2>
                  <p className="muted">All restaurant categories ({categories.length})</p>
                </div>
                <button
                  type="button"
                  className="primary-btn small-btn"
                  onClick={openAddCategoryModal}
                >
                  + Add Category
                </button>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Category</th>
                      <th>Food Items</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((cat, idx) => (
                      <tr key={cat.id}>
                        <td>{idx + 1}</td>
                        <td>
                          <div className="admin-thumb-cell">
                            {cat.image_url ? (
                              <img src={cat.image_url} alt={cat.name} className="admin-thumb-img" />
                            ) : (
                              <span className="admin-thumb-placeholder">No Img</span>
                            )}
                            <div className="admin-name-stack">
                              <strong>{cat.name}</strong>
                              {cat.description && (
                                <span className="admin-sub-desc">{cat.description}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>{cat.item_count} items</td>
                        <td className="row-actions">
                          <button
                            type="button"
                            className="link-action"
                            onClick={() => openEditCategoryModal(cat)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="danger-link"
                            onClick={() => handleDeleteCategory(cat.id)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 4. List Food Items grouped/filtered by Food Category */}
          {activeTab === 'items' && (
            <section className="panel">
              <div className="panel-header-row">
                <div>
                  <h2>Food Items by Category</h2>
                  <p className="muted">
                    {selectedFoodCategoryId === 'all'
                      ? `Showing all ${items.length} dishes across ${categories.length} categories`
                      : `Filtered by ${
                          categories.find((c) => String(c.id) === String(selectedFoodCategoryId))
                            ?.name || 'Category'
                        }`}
                  </p>
                </div>
                <button
                  type="button"
                  className="primary-btn small-btn"
                  onClick={() => openAddItemModal(selectedFoodCategoryId)}
                >
                  + Add Food Item
                </button>
              </div>

              <div className="category-filter-pills" role="group" aria-label="Filter by category">
                <button
                  type="button"
                  className={`cat-pill ${selectedFoodCategoryId === 'all' ? 'active' : ''}`}
                  onClick={() => setSelectedFoodCategoryId('all')}
                >
                  All ({items.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`cat-pill ${
                      String(selectedFoodCategoryId) === String(cat.id) ? 'active' : ''
                    }`}
                    onClick={() => setSelectedFoodCategoryId(String(cat.id))}
                  >
                    {cat.name} ({cat.item_count})
                  </button>
                ))}
              </div>

              <div className="grouped-items-list">
                {categories
                  .filter(
                    (cat) =>
                      selectedFoodCategoryId === 'all' ||
                      String(cat.id) === String(selectedFoodCategoryId)
                  )
                  .map((cat) => {
                    const catItems = items.filter((item) => item.category === cat.id)
                    return (
                      <div key={cat.id} className="category-group-block">
                        <div className="category-group-header">
                          <h3>
                            {cat.name} <span className="muted-inline">({catItems.length})</span>
                          </h3>
                          <button
                            type="button"
                            className="outline-btn small-btn"
                            onClick={() => openAddItemModal(cat.id)}
                          >
                            + Add to {cat.name}
                          </button>
                        </div>

                        {catItems.length === 0 ? (
                          <p className="muted">No food items in this category yet.</p>
                        ) : (
                          <div className="table-wrap">
                            <table>
                              <thead>
                                <tr>
                                  <th>Dish Name</th>
                                  <th>Type</th>
                                  <th>Price</th>
                                  <th>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {catItems.map((item) => (
                                  <tr key={item.id}>
                                    <td>
                                      <div className="admin-thumb-cell">
                                        {item.image_url ? (
                                          <img
                                            src={item.image_url}
                                            alt={item.name}
                                            className="admin-thumb-img"
                                          />
                                        ) : (
                                          <span className="admin-thumb-placeholder">No Img</span>
                                        )}
                                        <div className="admin-name-stack">
                                          <strong>{item.name}</strong>
                                          {item.description && (
                                            <span className="admin-sub-desc">{item.description}</span>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                    <td>
                                      <span
                                        className={`diet-badge ${item.is_veg ? 'veg' : 'non-veg'}`}
                                      >
                                        {item.is_veg ? 'Veg' : 'Non-Veg'}
                                      </span>
                                    </td>
                                    <td>₹{item.price}</td>
                                    <td className="row-actions">
                                      <button
                                        type="button"
                                        className="link-action"
                                        onClick={() => openEditItemModal(item)}
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        className="danger-link"
                                        onClick={() => handleDeleteItem(item.id)}
                                      >
                                        Delete
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )
                  })}
              </div>
            </section>
          )}

          {/* 5. List Customers with Block / Unblock Button */}
          {activeTab === 'customers' && (
            <section className="panel">
              <h2>Customers</h2>
              <p className="muted">Registered customers ({customers.length})</p>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Notes</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((cust) => (
                      <tr key={cust.id}>
                        <td>
                          <strong>{cust.name}</strong>
                        </td>
                        <td>{cust.phone_number}</td>
                        <td>{cust.notes || '—'}</td>
                        <td>
                          <span className={`status-pill ${cust.is_active ? 'active-pill' : 'blocked-pill'}`}>
                            {cust.is_active ? 'Active' : 'Blocked'}
                          </span>
                        </td>
                        <td className="row-actions">
                          <button
                            type="button"
                            className={cust.is_active ? 'danger-btn' : 'primary-btn small-btn'}
                            onClick={() => handleToggleBlockCustomer(cust)}
                          >
                            {cust.is_active ? 'Block' : 'Unblock'}
                          </button>
                          <button
                            type="button"
                            className="danger-link"
                            onClick={() => handleDeleteCustomer(cust.id)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 6. Delivery Agents Management */}
          {activeTab === 'delivery' && (
            <DeliveryAgentsSection
              token={token}
              onOrdersChanged={() => loadDashboardData(token)}
            />
          )}

          {/* 7. Sale Report */}
          {activeTab === 'sales' && salesReport && (
            <section className="panel">
              <h2>Sale Report</h2>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <span className="kpi-label">Today&apos;s Sales</span>
                  <strong className="kpi-value">
                    {salesReport.today_orders_count} (₹{salesReport.today_revenue.toFixed(2)})
                  </strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Total Revenue</span>
                  <strong className="kpi-value">₹{salesReport.total_revenue.toFixed(2)}</strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Active Orders</span>
                  <strong className="kpi-value">{salesReport.total_orders}</strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Avg Order Value</span>
                  <strong className="kpi-value">
                    ₹{salesReport.average_order_value.toFixed(2)}
                  </strong>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Order Status</th>
                      <th>Count</th>
                      <th>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesReport.status_breakdown.map((row) => (
                      <tr key={row.status}>
                        <td>
                          <span className="status-pill">{row.status}</span>
                        </td>
                        <td>{row.count}</td>
                        <td>₹{row.revenue.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Popup Modal: Add / Edit Category */}
      {categoryModalOpen && (
        <div className="modal-backdrop" onClick={() => setCategoryModalOpen(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={categoryForm.id ? 'Edit Category' : 'Add Category'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>{categoryForm.id ? 'Edit Category' : 'Add Category'}</h3>
              <button
                type="button"
                className="link-action"
                onClick={() => setCategoryModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="stack-form">
              <label>
                <span>Category Name</span>
                <input
                  type="text"
                  placeholder="e.g. Desserts"
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  autoFocus
                  required
                />
              </label>
              <label>
                <span>Description</span>
                <textarea
                  rows="3"
                  placeholder="Short description of this category..."
                  value={categoryForm.description}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, description: e.target.value })
                  }
                />
              </label>
              <ImagePickerField
                label="Category Images"
                maxImages={3}
                images={categoryForm.images}
                onChange={(images) => setCategoryForm({ ...categoryForm, images })}
              />
              <div className="form-actions">
                <button type="submit" className="primary-btn small-btn">
                  {categoryForm.id ? 'Save Changes' : 'Save Category'}
                </button>
                <button
                  type="button"
                  className="outline-btn small-btn"
                  onClick={() => setCategoryModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup Modal: Add / Edit Food Item */}
      {itemModalOpen && (
        <div className="modal-backdrop" onClick={() => setItemModalOpen(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={itemForm.id ? 'Edit Food Item' : 'Add Food Item'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>{itemForm.id ? 'Edit Food Item' : 'Add Food Item'}</h3>
              <button
                type="button"
                className="link-action"
                onClick={() => setItemModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="stack-form">
              <label>
                <span>Dish Name</span>
                <input
                  type="text"
                  placeholder="Chicken Mandhi"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  autoFocus
                  required
                />
              </label>
              <label>
                <span>Category</span>
                <select
                  value={itemForm.category}
                  onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Price (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="240"
                  value={itemForm.price}
                  onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })}
                />
              </label>
              <label>
                <span>Description</span>
                <textarea
                  rows="3"
                  placeholder="Ingredients, flavor notes, portion size..."
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                />
              </label>
              <ImagePickerField
                label="Dish Images"
                maxImages={3}
                images={itemForm.images}
                onChange={(images) => setItemForm({ ...itemForm, images })}
              />
              <div className="checkbox-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={itemForm.is_veg}
                    onChange={(e) => setItemForm({ ...itemForm, is_veg: e.target.checked })}
                  />
                  <span>Veg Item</span>
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={itemForm.is_available}
                    onChange={(e) => setItemForm({ ...itemForm, is_available: e.target.checked })}
                  />
                  <span>Available</span>
                </label>
              </div>
              <div className="form-actions">
                <button type="submit" className="primary-btn small-btn">
                  {itemForm.id ? 'Save Changes' : 'Add Food Item'}
                </button>
                <button
                  type="button"
                  className="outline-btn small-btn"
                  onClick={() => setItemModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Popup Modal: Confirm Logout */}
      {logoutConfirmOpen && (
        <div className="modal-backdrop" onClick={() => setLogoutConfirmOpen(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Logout"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>Confirm Logout</h3>
              <button
                type="button"
                className="link-action"
                onClick={() => setLogoutConfirmOpen(false)}
              >
                ✕
              </button>
            </div>
            <p className="muted">
              Are you sure you want to log out of <strong>QISSA Admin</strong> ({adminUser.username})?
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="primary-btn small-btn"
                onClick={() => {
                  setLogoutConfirmOpen(false)
                  handleLogout()
                }}
              >
                Yes, Log Out
              </button>
              <button
                type="button"
                className="outline-btn small-btn"
                onClick={() => setLogoutConfirmOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
