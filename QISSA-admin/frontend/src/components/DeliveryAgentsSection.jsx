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

export default function DeliveryAgentsSection({ token, onOrdersChanged }) {
  const [agents, setAgents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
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
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDeleteAgent(agentId) {
    setError('')
    try {
      await deleteDeliveryAgent(token, agentId)
      if (selectedAgentId === agentId) {
        setSelectedAgentId(null)
        setAgentDetail(null)
      }
      await loadAgents()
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
      if (onOrdersChanged) await onOrdersChanged()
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
    } catch (err) {
      setError(err.message)
    }
  }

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
        <section className="panel">
          <div className="panel-header-row">
            <div>
              <h2>Delivery Agents</h2>
              <p className="muted">
                Registered QISSA delivery partners ({agents.length}) · Agent login at{' '}
                <code>/agent</code>
              </p>
            </div>
            <button type="button" className="primary-btn small-btn" onClick={openAddModal}>
              + Add Delivery Agent
            </button>
          </div>

          {loading && agents.length === 0 ? (
            <p className="muted">Loading delivery agents...</p>
          ) : agents.length === 0 ? (
            <p className="muted">
              No delivery agents registered yet. Add an agent by phone number so they can sign in
              at <code>/agent</code>.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th>Deliveries</th>
                    <th>Wallet</th>
                    <th>Rating</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {agents.map((agent) => (
                    <tr key={agent.id}>
                      <td>
                        <strong>{agent.name}</strong>
                        <div className="muted-inline">{agent.phone_number}</div>
                        {agent.vehicle_info && (
                          <div className="muted-inline">{agent.vehicle_info}</div>
                        )}
                      </td>
                      <td>{formatDate(agent.joining_date)}</td>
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
                          <span className="muted-inline">
                            {agent.is_available ? 'Online' : 'Offline'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <strong>{agent.performance.total_deliveries}</strong> done ·{' '}
                        <span className="muted-inline">
                          {agent.performance.assigned_active_orders} active
                        </span>
                      </td>
                      <td>
                        <strong>₹{agent.wallet_balance.toFixed(2)}</strong>
                      </td>
                      <td>
                        {agent.performance.average_rating
                          ? `★ ${agent.performance.average_rating} (${agent.performance.review_count})`
                          : 'No reviews'}
                      </td>
                      <td>
                        <div className="row-actions wrap-actions">
                          <button
                            type="button"
                            className="link-action"
                            onClick={() => {
                              setSelectedAgentId(agent.id)
                              setDetailTab('orders')
                            }}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className="link-action"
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
                            onClick={() => handleDeleteAgent(agent.id)}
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
          )}
        </section>
      ) : (
        <section className="panel">
          <div className="panel-header-row">
            <div>
              <button
                type="button"
                className="outline-btn small-btn"
                onClick={() => {
                  setSelectedAgentId(null)
                  setAgentDetail(null)
                }}
              >
                ← Back to All Agents
              </button>
              <h2 className="agent-detail-heading">{agentDetail.agent.name}</h2>
              <p className="muted">
                {agentDetail.agent.phone_number}
                {agentDetail.agent.vehicle_info ? ` · ${agentDetail.agent.vehicle_info}` : ''} ·
                Joined {formatDate(agentDetail.agent.joining_date)} · Commission ₹
                {agentDetail.agent.commission_per_order}/order
              </p>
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
                className={
                  agentDetail.agent.is_blocked ? 'primary-btn small-btn' : 'danger-btn'
                }
                onClick={() => handleToggleBlock(agentDetail.agent)}
              >
                {agentDetail.agent.is_blocked ? 'Unblock' : 'Block'}
              </button>
            </div>
          </div>

          {/* Detail Subtabs */}
          <div className="category-filter-pills" role="tablist" aria-label="Agent detail sections">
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
                                  className="status-select"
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
                                className="link-action"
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
                <select
                  value={walletForm.tx_type}
                  onChange={(e) => setWalletForm({ ...walletForm, tx_type: e.target.value })}
                >
                  <option value="ADJUSTMENT">Wallet Adjustment (+/-)</option>
                  <option value="PAYOUT">Record Payout (-)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Amount (₹)"
                  value={walletForm.amount}
                  onChange={(e) => setWalletForm({ ...walletForm, amount: e.target.value })}
                  required
                />
                <input
                  type="text"
                  placeholder="Description (e.g. Weekly payout, Bonus)"
                  value={walletForm.description}
                  onChange={(e) => setWalletForm({ ...walletForm, description: e.target.value })}
                />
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
                              {tx.amount >= 0 ? `+₹${tx.amount.toFixed(2)}` : `-₹${Math.abs(tx.amount).toFixed(2)}`}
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
                          <td>{'★'.repeat(rev.rating)}{'☆'.repeat(5 - rev.rating)} ({rev.rating}/5)</td>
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
