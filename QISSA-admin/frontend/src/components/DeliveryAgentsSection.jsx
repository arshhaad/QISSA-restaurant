import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addAgentWalletTx,
  assignOrderToAgent,
  createDeliveryAgent,
  deleteDeliveryAgent,
  fetchDeliveryAgentDetail,
  fetchDeliveryAgents,
  updateDeliveryAgent,
} from '../api/admin'

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'Q'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export default function DeliveryAgentsSection({ token, onOrdersChanged }) {
  const [agents, setAgents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'online' | 'active' | 'inactive' | 'blocked'

  const [selectedAgentId, setSelectedAgentId] = useState(null)
  const [agentDetail, setAgentDetail] = useState(null)
  const [detailTab, setDetailTab] = useState('orders') // 'orders' | 'wallet' | 'reviews' | 'performance'
  const [orderSubFilter, setOrderSubFilter] = useState('all') // 'all' | 'assigned' | 'delivered' | 'cancelled'
  const [expandedOrder, setExpandedOrder] = useState(null)

  const [agentModalOpen, setAgentModalOpen] = useState(false)
  const [agentForm, setAgentForm] = useState({
    id: null,
    name: '',
    phone_number: '',
    vehicle_info: '',
    commission_per_order: '40',
    notes: '',
  })

  const [walletForm, setWalletForm] = useState({
    tx_type: 'ADJUSTMENT',
    amount: '',
    description: '',
  })

  const loadAgents = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchDeliveryAgents(token)
      setAgents(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [token])

  const loadDetail = useCallback(
    async (agentId) => {
      if (!agentId) return
      setError('')
      try {
        const data = await fetchDeliveryAgentDetail(token, agentId)
        setAgentDetail(data)
      } catch (err) {
        setError(err.message)
      }
    },
    [token]
  )

  useEffect(() => {
    loadAgents()
  }, [loadAgents])

  useEffect(() => {
    if (selectedAgentId) {
      loadDetail(selectedAgentId)
    }
  }, [selectedAgentId, loadDetail])

  async function syncParent() {
    if (onOrdersChanged) await onOrdersChanged()
  }

  function openAddModal() {
    setAgentForm({
      id: null,
      name: '',
      phone_number: '',
      vehicle_info: '',
      commission_per_order: '40',
      notes: '',
    })
    setAgentModalOpen(true)
  }

  function openEditModal(agent) {
    setAgentForm({
      id: agent.id,
      name: agent.name,
      phone_number: agent.phone_number,
      vehicle_info: agent.vehicle_info || '',
      commission_per_order: String(agent.commission_per_order ?? 40),
      notes: agent.notes || '',
    })
    setAgentModalOpen(true)
  }

  async function handleSaveAgent(e) {
    e.preventDefault()
    setError('')
    const payload = {
      name: agentForm.name.trim(),
      phone_number: agentForm.phone_number.trim(),
      vehicle_info: agentForm.vehicle_info.trim(),
      commission_per_order: Number(agentForm.commission_per_order || 40),
      notes: agentForm.notes.trim(),
    }
    try {
      if (agentForm.id) {
        await updateDeliveryAgent(token, agentForm.id, payload)
      } else {
        await createDeliveryAgent(token, payload)
      }
      setAgentModalOpen(false)
      await loadAgents()
      if (selectedAgentId) await loadDetail(selectedAgentId)
      await syncParent()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleToggleActive(agent) {
    setError('')
    try {
      await updateDeliveryAgent(token, agent.id, { is_active: !agent.is_active })
      await loadAgents()
      if (selectedAgentId === agent.id) await loadDetail(agent.id)
      await syncParent()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleToggleBlock(agent) {
    setError('')
    try {
      await updateDeliveryAgent(token, agent.id, { is_blocked: !agent.is_blocked })
      await loadAgents()
      if (selectedAgentId === agent.id) await loadDetail(agent.id)
      await syncParent()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDeleteAgent(agent) {
    if (!window.confirm(`Remove delivery agent "${agent.name}" (${agent.phone_number})?`)) {
      return
    }
    setError('')
    try {
      await deleteDeliveryAgent(token, agent.id)
      if (selectedAgentId === agent.id) {
        setSelectedAgentId(null)
        setAgentDetail(null)
      }
      await loadAgents()
      await syncParent()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleReassignOrder(orderId, newAgentId) {
    setError('')
    try {
      await assignOrderToAgent(token, orderId, newAgentId ? Number(newAgentId) : null)
      await loadAgents()
      if (selectedAgentId) await loadDetail(selectedAgentId)
      await syncParent()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleWalletSubmit(e) {
    e.preventDefault()
    if (!selectedAgentId || !walletForm.amount) return
    setError('')
    try {
      await addAgentWalletTx(token, selectedAgentId, {
        tx_type: walletForm.tx_type,
        amount: Number(walletForm.amount),
        description: walletForm.description.trim(),
      })
      setWalletForm({ tx_type: 'ADJUSTMENT', amount: '', description: '' })
      await loadDetail(selectedAgentId)
      await loadAgents()
      await syncParent()
    } catch (err) {
      setError(err.message)
    }
  }

  const summary = useMemo(() => {
    const active = agents.filter((a) => a.is_active && !a.is_blocked).length
    const online = agents.filter((a) => a.is_active && !a.is_blocked && a.is_available).length
    const deliveries = agents.reduce((sum, a) => sum + (a.performance?.total_deliveries || 0), 0)
    const inTransit = agents.reduce(
      (sum, a) => sum + (a.performance?.assigned_active_orders || 0),
      0
    )
    const totalWallet = agents.reduce((sum, a) => sum + Number(a.wallet_balance || 0), 0)
    const rated = agents.filter((a) => a.performance?.average_rating != null)
    const avgRating =
      rated.length > 0
        ? (
            rated.reduce((sum, a) => sum + Number(a.performance.average_rating), 0) / rated.length
          ).toFixed(1)
        : null
    return { active, online, deliveries, inTransit, totalWallet, avgRating }
  }, [agents])

  const filteredAgents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return agents.filter((a) => {
      if (statusFilter === 'online' && !(a.is_active && !a.is_blocked && a.is_available)) {
        return false
      }
      if (statusFilter === 'active' && !(a.is_active && !a.is_blocked)) {
        return false
      }
      if (statusFilter === 'inactive' && a.is_active) {
        return false
      }
      if (statusFilter === 'blocked' && !a.is_blocked) {
        return false
      }
      if (!q) return true
      return (
        a.name.toLowerCase().includes(q) ||
        a.phone_number.toLowerCase().includes(q) ||
        (a.vehicle_info || '').toLowerCase().includes(q)
      )
    })
  }, [agents, searchQuery, statusFilter])

  const filteredAgentOrders = useMemo(() => {
    const list = agentDetail?.orders || []
    if (orderSubFilter === 'assigned') {
      return list.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED')
    }
    if (orderSubFilter === 'delivered') {
      return list.filter((o) => o.status === 'DELIVERED')
    }
    if (orderSubFilter === 'cancelled') {
      return list.filter((o) => o.status === 'CANCELLED')
    }
    return list
  }, [agentDetail, orderSubFilter])

  const activeAssignableAgents = useMemo(
    () => agents.filter((a) => a.is_active && !a.is_blocked),
    [agents]
  )

  function formatDate(iso) {
    if (!iso) return '—'
    try {
      return new Date(iso).toLocaleDateString('en-GB')
    } catch {
      return '—'
    }
  }

  return (
    <div className="reports-stack">
      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}

      {/* Agent List or Agent Details */}
      {!selectedAgentId || !agentDetail ? (
        <>
          {/* Premium Summary KPI Cards */}
          <section className="agent-summary-strip" aria-label="Delivery fleet overview">
            <div className="agent-lux-kpi">
              <div className="agent-lux-kpi-top">
                <span className="kpi-label">Fleet Partners</span>
                <span className="agent-kpi-chip">{summary.active} active</span>
              </div>
              <strong className="agent-lux-val">{agents.length}</strong>
              <span className="kpi-sub">Registered QISSA riders</span>
            </div>

            <div className="agent-lux-kpi">
              <div className="agent-lux-kpi-top">
                <span className="kpi-label">Online &amp; Ready</span>
                <span className="agent-live-badge">
                  <span className="agent-live-dot" /> Live
                </span>
              </div>
              <strong className="agent-lux-val">{summary.online}</strong>
              <span className="kpi-sub">Available for instant dispatch</span>
            </div>

            <div className="agent-lux-kpi">
              <div className="agent-lux-kpi-top">
                <span className="kpi-label">Total Deliveries</span>
                <span className="agent-kpi-chip">{summary.inTransit} in transit</span>
              </div>
              <strong className="agent-lux-val">{summary.deliveries}</strong>
              <span className="kpi-sub">Completed across all riders</span>
            </div>

            <div className="agent-lux-kpi">
              <div className="agent-lux-kpi-top">
                <span className="kpi-label">Partner Wallets</span>
                <span className="agent-kpi-chip">
                  {summary.avgRating ? `★ ${summary.avgRating}` : 'Unrated'}
                </span>
              </div>
              <strong className="agent-lux-val">₹{summary.totalWallet.toFixed(2)}</strong>
              <span className="kpi-sub">Combined payable balance</span>
            </div>
          </section>

          <section className="panel agent-directory-panel">
            <div className="agent-directory-header">
              <div>
                <h2>Delivery Partners</h2>
                <p className="muted">
                  Manage rider accounts, assignments, wallets &amp; ratings · Portal:{' '}
                  <a
                    href="http://localhost:5173/agent"
                    target="_blank"
                    rel="noreferrer"
                    className="agent-portal-link"
                  >
                    /agent ↗
                  </a>
                </p>
              </div>
              <button type="button" className="primary-btn agent-add-cta" onClick={openAddModal}>
                + Add Delivery Agent
              </button>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="agent-toolbar">
              <div className="agent-search-wrap">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  className="agent-search-input"
                  placeholder="Search by agent name, phone, or vehicle..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="category-filter-pills" role="group" aria-label="Filter delivery agents">
                {[
                  { id: 'all', label: `All (${agents.length})` },
                  { id: 'online', label: `Online (${summary.online})` },
                  { id: 'active', label: `Active (${summary.active})` },
                  { id: 'inactive', label: 'Inactive' },
                  { id: 'blocked', label: 'Blocked' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`cat-pill ${statusFilter === f.id ? 'active' : ''}`}
                    onClick={() => setStatusFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loading && agents.length === 0 ? (
              <p className="muted">Loading delivery agents...</p>
            ) : filteredAgents.length === 0 ? (
              <div className="agent-empty-state">
                <p className="muted">
                  {agents.length === 0
                    ? 'No delivery agents registered yet. Click "+ Add Delivery Agent" to onboard your first rider.'
                    : 'No delivery agents match your current search or filter.'}
                </p>
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Directory Table */}
                <div className="table-wrap agent-desktop-table">
                  <table className="agent-lux-table">
                    <thead>
                      <tr>
                        <th>Delivery Partner</th>
                        <th>Joined</th>
                        <th>Availability</th>
                        <th>Deliveries</th>
                        <th>Wallet Balance</th>
                        <th>Rating</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAgents.map((agent) => (
                        <tr key={agent.id}>
                          <td>
                            <div className="agent-identity-cell">
                              <span className="agent-avatar" aria-hidden="true">
                                {getInitials(agent.name)}
                              </span>
                              <div>
                                <div className="agent-name-row">
                                  <strong className="agent-name-link">{agent.name}</strong>
                                  {agent.vehicle_info && (
                                    <span className="agent-vehicle-chip">{agent.vehicle_info}</span>
                                  )}
                                </div>
                                <span className="muted-inline">{agent.phone_number}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="agent-date-chip">{formatDate(agent.joining_date)}</span>
                          </td>
                          <td>
                            <div className="agent-status-stack">
                              <span
                                className={`status-pill ${
                                  agent.is_blocked
                                    ? 'blocked-pill'
                                    : agent.is_active
                                      ? 'active-pill'
                                      : ''
                                }`}
                              >
                                {agent.is_blocked
                                  ? 'Blocked'
                                  : agent.is_active
                                    ? 'Active'
                                    : 'Inactive'}
                              </span>
                              <span
                                className={`agent-avail-indicator ${
                                  agent.is_available ? 'is-online' : 'is-offline'
                                }`}
                              >
                                <span className="avail-dot" />
                                {agent.is_available ? 'Online' : 'Offline'}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="agent-metric-cell">
                              <strong>{agent.performance.total_deliveries}</strong>{' '}
                              <span className="muted-inline">done</span>
                              <div className="muted-inline">
                                {agent.performance.assigned_active_orders} active
                              </div>
                            </div>
                          </td>
                          <td>
                            <strong className="agent-wallet-amount">
                              ₹{agent.wallet_balance.toFixed(2)}
                            </strong>
                            <div className="muted-inline">
                              ₹{Number(agent.commission_per_order || 0).toFixed(0)}/order
                            </div>
                          </td>
                          <td>
                            {agent.performance.average_rating ? (
                              <span className="agent-rating-pill">
                                ★ {agent.performance.average_rating}{' '}
                                <span>({agent.performance.review_count})</span>
                              </span>
                            ) : (
                              <span className="muted-inline">No reviews</span>
                            )}
                          </td>
                          <td>
                            <div className="agent-actions-bar">
                              <button
                                type="button"
                                className="agent-action-primary"
                                onClick={() => {
                                  setSelectedAgentId(agent.id)
                                  setDetailTab('orders')
                                }}
                              >
                                Manage →
                              </button>
                              <button
                                type="button"
                                className="agent-action-ghost"
                                onClick={() => openEditModal(agent)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="agent-action-ghost"
                                onClick={() => handleToggleActive(agent)}
                              >
                                {agent.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                className={
                                  agent.is_blocked ? 'agent-action-primary' : 'agent-action-danger'
                                }
                                onClick={() => handleToggleBlock(agent)}
                              >
                                {agent.is_blocked ? 'Unblock' : 'Block'}
                              </button>
                              <button
                                type="button"
                                className="danger-link"
                                onClick={() => handleDeleteAgent(agent)}
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Compact Tablet Responsive Cards */}
                <div className="agent-mobile-cards">
                  {filteredAgents.map((agent) => (
                    <article key={agent.id} className="agent-mobile-card">
                      <div className="agent-mobile-card-top">
                        <div className="agent-identity-cell">
                          <span className="agent-avatar" aria-hidden="true">
                            {getInitials(agent.name)}
                          </span>
                          <div>
                            <strong>{agent.name}</strong>
                            <div className="muted-inline">{agent.phone_number}</div>
                            {agent.vehicle_info && (
                              <span className="agent-vehicle-chip">{agent.vehicle_info}</span>
                            )}
                          </div>
                        </div>

                        <div className="agent-status-stack align-end">
                          <span
                            className={`status-pill ${
                              agent.is_blocked
                                ? 'blocked-pill'
                                : agent.is_active
                                  ? 'active-pill'
                                  : ''
                            }`}
                          >
                            {agent.is_blocked
                              ? 'Blocked'
                              : agent.is_active
                                ? 'Active'
                                : 'Inactive'}
                          </span>
                          <span
                            className={`agent-avail-indicator ${
                              agent.is_available ? 'is-online' : 'is-offline'
                            }`}
                          >
                            <span className="avail-dot" />
                            {agent.is_available ? 'Online' : 'Offline'}
                          </span>
                        </div>
                      </div>

                      <div className="agent-mobile-metrics">
                        <div>
                          <span>Deliveries</span>
                          <strong>
                            {agent.performance.total_deliveries} ({agent.performance.assigned_active_orders}{' '}
                            active)
                          </strong>
                        </div>
                        <div>
                          <span>Wallet</span>
                          <strong>₹{agent.wallet_balance.toFixed(2)}</strong>
                        </div>
                        <div>
                          <span>Joined</span>
                          <strong>{formatDate(agent.joining_date)}</strong>
                        </div>
                        <div>
                          <span>Rating</span>
                          <strong>
                            {agent.performance.average_rating
                              ? `★ ${agent.performance.average_rating}`
                              : 'No reviews'}
                          </strong>
                        </div>
                      </div>

                      <div className="agent-mobile-actions">
                        <button
                          type="button"
                          className="primary-btn small-btn"
                          onClick={() => {
                            setSelectedAgentId(agent.id)
                            setDetailTab('orders')
                          }}
                        >
                          Manage Details →
                        </button>
                        <button
                          type="button"
                          className="outline-btn small-btn"
                          onClick={() => openEditModal(agent)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="outline-btn small-btn"
                          onClick={() => handleToggleActive(agent)}
                        >
                          {agent.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className={agent.is_blocked ? 'primary-btn small-btn' : 'danger-btn'}
                          onClick={() => handleToggleBlock(agent)}
                        >
                          {agent.is_blocked ? 'Unblock' : 'Block'}
                        </button>
                        <button
                          type="button"
                          className="danger-link"
                          onClick={() => handleDeleteAgent(agent)}
                        >
                          Remove
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      ) : (
        <section className="panel agent-detail-panel">
          <div className="agent-detail-hero">
            <div className="agent-detail-hero-left">
              <button
                type="button"
                className="outline-btn small-btn"
                onClick={() => {
                  setSelectedAgentId(null)
                  setAgentDetail(null)
                }}
              >
                ← All Delivery Agents
              </button>

              <div className="agent-detail-identity">
                <span className="agent-avatar agent-avatar-lg" aria-hidden="true">
                  {getInitials(agentDetail.agent.name)}
                </span>
                <div>
                  <div className="agent-name-row">
                    <h2 className="agent-detail-title">{agentDetail.agent.name}</h2>
                    <span
                      className={`status-pill ${
                        agentDetail.agent.is_blocked
                          ? 'blocked-pill'
                          : agentDetail.agent.is_active
                            ? 'active-pill'
                            : ''
                      }`}
                    >
                      {agentDetail.agent.is_blocked
                        ? 'Blocked'
                        : agentDetail.agent.is_active
                          ? 'Active'
                          : 'Inactive'}
                    </span>
                    <span
                      className={`agent-avail-indicator ${
                        agentDetail.agent.is_available ? 'is-online' : 'is-offline'
                      }`}
                    >
                      <span className="avail-dot" />
                      {agentDetail.agent.is_available ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <p className="muted">
                    {agentDetail.agent.phone_number}
                    {agentDetail.agent.vehicle_info ? ` · ${agentDetail.agent.vehicle_info}` : ''} ·
                    Joined {formatDate(agentDetail.agent.joining_date)} · Commission ₹
                    {agentDetail.agent.commission_per_order}/order
                  </p>
                </div>
              </div>
            </div>

            <div className="row-actions wrap-actions">
              <button
                type="button"
                className="outline-btn small-btn"
                onClick={() => openEditModal(agentDetail.agent)}
              >
                Edit Info
              </button>
              <button
                type="button"
                className="outline-btn small-btn"
                onClick={() => handleToggleActive(agentDetail.agent)}
              >
                {agentDetail.agent.is_active ? 'Deactivate' : 'Activate'}
              </button>
              <button
                type="button"
                className={agentDetail.agent.is_blocked ? 'primary-btn small-btn' : 'danger-btn'}
                onClick={() => handleToggleBlock(agentDetail.agent)}
              >
                {agentDetail.agent.is_blocked ? 'Unblock' : 'Block'}
              </button>
            </div>
          </div>

          {/* Detail Subtabs */}
          <div className="category-filter-pills agent-detail-tabs" role="tablist" aria-label="Agent detail sections">
            {[
              { id: 'orders', label: `Agent Orders (${agentDetail.orders.length})` },
              { id: 'wallet', label: `Wallet (₹${agentDetail.agent.wallet_balance.toFixed(0)})` },
              { id: 'reviews', label: `Customer Reviews (${agentDetail.reviews.length})` },
              { id: 'performance', label: 'Performance' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={detailTab === t.id}
                className={`cat-pill ${detailTab === t.id ? 'active' : ''}`}
                onClick={() => setDetailTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* 1C. Agent Orders & Reassign */}
          {detailTab === 'orders' && (
            <div>
              <div className="category-filter-pills">
                {[
                  { id: 'all', label: 'All Assigned' },
                  { id: 'assigned', label: 'Currently Assigned' },
                  { id: 'delivered', label: 'Delivered' },
                  { id: 'cancelled', label: 'Cancelled' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`cat-pill ${orderSubFilter === f.id ? 'active' : ''}`}
                    onClick={() => setOrderSubFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredAgentOrders.length === 0 ? (
                <p className="muted">No orders in this filter for {agentDetail.agent.name}.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Customer</th>
                        <th>Address</th>
                        <th>Status</th>
                        <th>Total</th>
                        <th>Reassign / Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAgentOrders.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <strong>{order.order_number}</strong>
                            <div className="muted-inline">{formatDate(order.created_at)}</div>
                          </td>
                          <td>
                            <div>{order.customer_name}</div>
                            <span className="muted-inline">{order.customer_phone}</span>
                          </td>
                          <td>{order.delivery_address}</td>
                          <td>
                            <span
                              className={`order-badge status-${String(order.status).toLowerCase()}`}
                            >
                              {order.status}
                            </span>
                          </td>
                          <td>₹{Number(order.total_amount).toFixed(2)}</td>
                          <td>
                            <div className="row-actions wrap-actions">
                              {order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && (
                                <select
                                  className="agent-assign-select"
                                  value={order.delivery_agent_id || ''}
                                  onChange={(e) => handleReassignOrder(order.id, e.target.value)}
                                >
                                  <option value="">Unassign</option>
                                  {activeAssignableAgents.map((ag) => (
                                    <option key={ag.id} value={ag.id}>
                                      {ag.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                className="agent-action-ghost"
                                onClick={() =>
                                  setExpandedOrder(expandedOrder?.id === order.id ? null : order)
                                }
                              >
                                {expandedOrder?.id === order.id ? 'Hide' : 'Details'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {expandedOrder && (
                <div className="agent-order-detail-box">
                  <h4>
                    Order {expandedOrder.order_number} Details ({expandedOrder.status})
                  </h4>
                  <p className="muted">
                    Items:{' '}
                    {(expandedOrder.items || [])
                      .map((i) => `${i.quantity}× ${i.dish_name} (₹${i.unit_price})`)
                      .join(', ')}
                  </p>
                  {expandedOrder.cancelled_by && (
                    <p className="muted">
                      Cancelled by {expandedOrder.cancelled_by}:{' '}
                      {expandedOrder.cancellation_reason || '—'}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 1D. Agent Wallet Management */}
          {detailTab === 'wallet' && (
            <div className="reports-stack">
              <div className="kpi-grid">
                <div className="kpi-card">
                  <span className="kpi-label">Wallet Balance</span>
                  <strong className="kpi-value">
                    ₹{agentDetail.agent.wallet_balance.toFixed(2)}
                  </strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Total Earnings</span>
                  <strong className="kpi-value">
                    ₹{agentDetail.agent.total_earnings.toFixed(2)}
                  </strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Delivery Commission</span>
                  <strong className="kpi-value">
                    ₹{agentDetail.agent.commission_per_order.toFixed(2)}/order
                  </strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Total Payouts</span>
                  <strong className="kpi-value">
                    ₹{agentDetail.agent.total_payouts.toFixed(2)}
                  </strong>
                </div>
              </div>

              <form onSubmit={handleWalletSubmit} className="wallet-adjust-form">
                <label>
                  <span>Entry Type</span>
                  <select
                    value={walletForm.tx_type}
                    onChange={(e) => setWalletForm({ ...walletForm, tx_type: e.target.value })}
                  >
                    <option value="ADJUSTMENT">Wallet Adjustment (+/-)</option>
                    <option value="PAYOUT">Record Payout (-)</option>
                  </select>
                </label>
                <label>
                  <span>Amount (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 250"
                    value={walletForm.amount}
                    onChange={(e) => setWalletForm({ ...walletForm, amount: e.target.value })}
                    required
                  />
                </label>
                <label>
                  <span>Description</span>
                  <input
                    type="text"
                    placeholder="Weekly payout, bonus..."
                    value={walletForm.description}
                    onChange={(e) => setWalletForm({ ...walletForm, description: e.target.value })}
                  />
                </label>
                <button type="submit" className="primary-btn small-btn">
                  Apply Entry
                </button>
              </form>

              {agentDetail.transactions.length === 0 ? (
                <p className="muted">No wallet transactions recorded yet.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Amount</th>
                        <th>Order</th>
                        <th>Description</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {agentDetail.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td>
                            <span className="status-pill">{tx.tx_type}</span>
                          </td>
                          <td>
                            <strong style={{ color: tx.amount >= 0 ? '#166534' : '#991b1b' }}>
                              {tx.amount >= 0
                                ? `+₹${tx.amount.toFixed(2)}`
                                : `-₹${Math.abs(tx.amount).toFixed(2)}`}
                            </strong>
                          </td>
                          <td>{tx.order_number || '—'}</td>
                          <td>{tx.description || '—'}</td>
                          <td>{formatDate(tx.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 1E. Customer Reviews */}
          {detailTab === 'reviews' && (
            <div>
              <p className="muted">
                Average Rating:{' '}
                <strong>
                  {agentDetail.agent.performance.average_rating
                    ? `★ ${agentDetail.agent.performance.average_rating} / 5`
                    : 'No reviews yet'}
                </strong>{' '}
                ({agentDetail.reviews.length} reviews)
              </p>

              {agentDetail.reviews.length === 0 ? (
                <p className="muted">No customer reviews for this delivery agent yet.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Customer</th>
                        <th>Rating</th>
                        <th>Comment</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {agentDetail.reviews.map((rev) => (
                        <tr key={rev.id}>
                          <td>
                            <strong>{rev.order_number || `#${rev.order_id}`}</strong>
                          </td>
                          <td>{rev.customer_name}</td>
                          <td>
                            <span className="agent-rating-pill">
                              {'★'.repeat(rev.rating)}
                              {'☆'.repeat(5 - rev.rating)} ({rev.rating}/5)
                            </span>
                          </td>
                          <td>{rev.comment}</td>
                          <td>{formatDate(rev.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 1F. Agent Performance */}
          {detailTab === 'performance' && (
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-label">Completed Deliveries</span>
                <strong className="kpi-value">
                  {agentDetail.agent.performance.total_deliveries}
                </strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Cancelled Deliveries</span>
                <strong className="kpi-value">
                  {agentDetail.agent.performance.total_cancelled}
                </strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Total Active Days</span>
                <strong className="kpi-value">{agentDetail.agent.performance.active_days}</strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Total Inactive Days</span>
                <strong className="kpi-value">
                  {agentDetail.agent.performance.inactive_days}
                </strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Total Days Since Joining</span>
                <strong className="kpi-value">
                  {agentDetail.agent.performance.total_joined_days}
                </strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Last Active Date</span>
                <strong className="kpi-value">
                  {formatDate(agentDetail.agent.performance.last_active_date)}
                </strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Overall Customer Rating</span>
                <strong className="kpi-value">
                  {agentDetail.agent.performance.average_rating
                    ? `★ ${agentDetail.agent.performance.average_rating}`
                    : '—'}
                </strong>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Modal: Add / Edit Delivery Agent */}
      {agentModalOpen && (
        <div className="modal-backdrop" onClick={() => setAgentModalOpen(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={agentForm.id ? 'Edit Delivery Agent' : 'Add Delivery Agent'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>{agentForm.id ? 'Edit Delivery Agent' : 'Add Delivery Agent'}</h3>
              <button
                type="button"
                className="link-action"
                onClick={() => setAgentModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveAgent} className="stack-form">
              <label>
                <span>Agent Name</span>
                <input
                  type="text"
                  placeholder="e.g. Rafi K."
                  value={agentForm.name}
                  onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })}
                  required
                />
              </label>
              <label>
                <span>Phone Number (+91 Indian Mobile)</span>
                <input
                  type="tel"
                  placeholder="9876543210"
                  value={agentForm.phone_number}
                  onChange={(e) => setAgentForm({ ...agentForm, phone_number: e.target.value })}
                  required
                />
              </label>
              <label>
                <span>Vehicle Info</span>
                <input
                  type="text"
                  placeholder="e.g. KL-07 Bike"
                  value={agentForm.vehicle_info}
                  onChange={(e) => setAgentForm({ ...agentForm, vehicle_info: e.target.value })}
                />
              </label>
              <label>
                <span>Delivery Commission per Order (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={agentForm.commission_per_order}
                  onChange={(e) =>
                    setAgentForm({ ...agentForm, commission_per_order: e.target.value })
                  }
                />
              </label>
              <label>
                <span>Notes</span>
                <textarea
                  rows="2"
                  placeholder="Optional notes..."
                  value={agentForm.notes}
                  onChange={(e) => setAgentForm({ ...agentForm, notes: e.target.value })}
                />
              </label>
              <div className="form-actions">
                <button type="submit" className="primary-btn small-btn">
                  {agentForm.id ? 'Save Changes' : 'Create Agent Account'}
                </button>
                <button
                  type="button"
                  className="outline-btn small-btn"
                  onClick={() => setAgentModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
