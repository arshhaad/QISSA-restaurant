import { useEffect, useMemo, useState } from 'react'
import { fetchOrderDeliveryReview, submitDeliveryReview } from '../api/delivery'

export default function OrdersPage({
  orders,
  paymentsByOrder,
  orderSteps,
  selectedOrderId,
  getDishImage,
  onSelectOrder,
  onBackHome,
  onRefresh,
  onOrderAgain,
  onOpenDish,
  onBrowseMenu,
}) {
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [agentReview, setAgentReview] = useState(null)
  const [agentReviewLoading, setAgentReviewLoading] = useState(false)
  const [agentRating, setAgentRating] = useState(5)
  const [agentComment, setAgentComment] = useState('')
  const [agentReviewSubmitting, setAgentReviewSubmitting] = useState(false)
  const [agentReviewError, setAgentReviewError] = useState('')
  const [agentReviewSuccess, setAgentReviewSuccess] = useState('')

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  )

  useEffect(() => {
    setAgentReview(null)
    setAgentReviewError('')
    setAgentReviewSuccess('')
    setAgentRating(5)
    setAgentComment('')

    if (!selectedOrder || selectedOrder.status !== 'DELIVERED') return
    let active = true
    setAgentReviewLoading(true)
    fetchOrderDeliveryReview(selectedOrder.id)
      .then((rev) => {
        if (active) setAgentReview(rev)
      })
      .catch(() => {
        if (active) setAgentReview(null)
      })
      .finally(() => {
        if (active) setAgentReviewLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedOrder?.id, selectedOrder?.status])

  async function handleSubmitAgentReview(event) {
    event.preventDefault()
    if (!selectedOrder) return
    setAgentReviewError('')
    setAgentReviewSuccess('')
    if (agentComment.trim().length < 2) {
      setAgentReviewError('Please enter brief feedback about your delivery experience.')
      return
    }
    setAgentReviewSubmitting(true)
    try {
      const created = await submitDeliveryReview({
        order_id: selectedOrder.id,
        order_number: selectedOrder.order_number,
        agent_id: selectedOrder.delivery_agent_id,
        customer_phone: selectedOrder.customer_phone,
        customer_name: selectedOrder.customer_name,
        rating: Number(agentRating),
        comment: agentComment.trim(),
      })
      setAgentReview(created)
      setAgentReviewSuccess('Thank you! Your delivery agent review has been submitted.')
    } catch (err) {
      setAgentReviewError(err.message)
    } finally {
      setAgentReviewSubmitting(false)
    }
  }

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return orders
    if (statusFilter === 'ACTIVE') {
      return orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED')
    }
    return orders.filter((o) => o.status === statusFilter)
  }, [orders, statusFilter])

  function formatDateTime(iso) {
    if (!iso) return ''
    try {
      return new Date(iso).toLocaleString([], {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return ''
    }
  }

  if (selectedOrder) {
    const currentIdx = orderSteps.findIndex((s) => s.key === selectedOrder.status)
    const payment = paymentsByOrder[selectedOrder.id]

    return (
      <main className="home-main profile-page-main orders-page-main">
        <div className="orders-page-topbar">
          <div className="page-breadcrumb-row">
            <button
              type="button"
              className="outline-btn small-btn"
              onClick={() => onSelectOrder(null)}
            >
              ← Back to Orders
            </button>
            <div>
              <h1>Order {selectedOrder.order_number}</h1>
              <p className="section-hint">
                Placed on {formatDateTime(selectedOrder.created_at) || 'Recently'}
              </p>
            </div>
          </div>
          <div className="orders-topbar-actions">
            <span className={`order-status-tag large status-${selectedOrder.status.toLowerCase()}`}>
              {selectedOrder.status.replace(/_/g, ' ')}
            </span>
            <button type="button" className="outline-btn small-btn" onClick={onRefresh}>
              Refresh Status
            </button>
          </div>
        </div>

        {/* Live Tracking Timeline */}
        <section className="order-detail-card">
          <div className="panel-top-row">
            <h2>Live Order Tracking</h2>
            <span className="section-hint">Auto-updates every 5 seconds</span>
          </div>

          {selectedOrder.status === 'CANCELLED' ? (
            <div className="alert error">This order has been cancelled.</div>
          ) : (
            <div className="order-progress order-progress-lg" aria-label="Order progress">
              {orderSteps.map((step, idx) => (
                <div
                  key={step.key}
                  className={`progress-step ${idx <= currentIdx ? 'done' : ''}`}
                >
                  <span className="progress-dot" />
                  <span className="progress-label">{step.label}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Order Details 2-Column Layout */}
        <div className="order-details-grid">
          {/* Items Breakdown */}
          <section className="order-detail-card">
            <div className="panel-top-row">
              <h2>Items Ordered ({selectedOrder.items.length})</h2>
              <button
                type="button"
                className="primary-btn small-btn"
                onClick={() => onOrderAgain(selectedOrder)}
              >
                Order Again
              </button>
            </div>

            <div className="order-items-breakdown">
              {selectedOrder.items.map((item) => {
                const lineTotal = item.unit_price * item.quantity
                return (
                  <div key={item.id} className="order-item-row">
                    <img
                      src={getDishImage(item.dish_name, '')}
                      alt={item.dish_name}
                      className="order-item-thumb"
                    />
                    <div className="order-item-info">
                      <button
                        type="button"
                        className="order-item-link"
                        onClick={() => onOpenDish({ name: item.dish_name, is_veg: item.is_veg })}
                      >
                        {item.dish_name}
                      </button>
                      <span className="order-item-meta">
                        {item.quantity} × ₹{item.unit_price.toFixed(2)}
                      </span>
                    </div>
                    <div className="order-item-right">
                      <strong>₹{lineTotal.toFixed(2)}</strong>
                      {selectedOrder.status === 'DELIVERED' && (
                        <button
                          type="button"
                          className="link-btn small-review-link"
                          onClick={() => onOpenDish({ name: item.dish_name, is_veg: item.is_veg })}
                        >
                          Write Review →
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="order-total-summary">
              <span>Delivery Fee</span>
              <span>FREE</span>
            </div>
            <div className="order-total-summary grand">
              <strong>Order Total</strong>
              <strong>₹{selectedOrder.total_amount.toFixed(2)}</strong>
            </div>
          </section>

          {/* Delivery & Payment Info */}
          <div className="order-side-stack">
            <section className="order-detail-card">
              <h2>Delivery Details</h2>
              <div className="detail-kv-list">
                <div>
                  <span>Customer</span>
                  <strong>{selectedOrder.customer_name}</strong>
                </div>
                <div>
                  <span>Phone</span>
                  <strong>{selectedOrder.customer_phone}</strong>
                </div>
                <div>
                  <span>Address</span>
                  <strong>{selectedOrder.delivery_address}</strong>
                </div>
                {selectedOrder.delivered_at && (
                  <div>
                    <span>Delivered At</span>
                    <strong>{formatDateTime(selectedOrder.delivered_at)}</strong>
                  </div>
                )}
              </div>
            </section>

            {/* Assigned Delivery Agent & Customer Review */}
            <section className="order-detail-card">
              <h2>Delivery Partner &amp; Review</h2>
              {selectedOrder.delivery_agent_id || selectedOrder.delivery_agent_name ? (
                <>
                  <div className="detail-kv-list">
                    <div>
                      <span>Assigned Agent</span>
                      <strong>{selectedOrder.delivery_agent_name || 'Delivery Partner'}</strong>
                    </div>
                    {selectedOrder.delivery_agent_phone && (
                      <div>
                        <span>Agent Phone</span>
                        <strong>{selectedOrder.delivery_agent_phone}</strong>
                      </div>
                    )}
                  </div>

                  {selectedOrder.status === 'DELIVERED' ? (
                    <div className="agent-review-panel">
                      {agentReviewSuccess && (
                        <div className="alert success" role="status">
                          {agentReviewSuccess}
                        </div>
                      )}
                      {agentReviewError && (
                        <div className="alert error" role="alert">
                          {agentReviewError}
                        </div>
                      )}

                      {agentReviewLoading ? (
                        <p className="empty-text">Checking your delivery review...</p>
                      ) : agentReview ? (
                        <div className="submitted-review-box">
                          <div className="submitted-review-head">
                            <span className="review-stars-display" aria-label={`${agentReview.rating} out of 5 stars`}>
                              {'★'.repeat(agentReview.rating)}
                              {'☆'.repeat(Math.max(0, 5 - agentReview.rating))}
                            </span>
                            <span className="review-confirmed-pill">Review Submitted</span>
                          </div>
                          <p className="submitted-review-comment">{agentReview.comment}</p>
                          <p className="empty-text">
                            Submitted on {formatDateTime(agentReview.created_at) || 'Recently'} · One
                            review allowed per delivered order.
                          </p>
                        </div>
                      ) : (
                        <form onSubmit={handleSubmitAgentReview} className="agent-review-form">
                          <span className="field-label">Rate Your Delivery Partner</span>
                          <div className="star-picker" role="radiogroup" aria-label="Star rating">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                className={`star-btn ${agentRating >= star ? 'active' : ''}`}
                                onClick={() => setAgentRating(star)}
                                aria-label={`${star} star${star > 1 ? 's' : ''}`}
                              >
                                ★
                              </button>
                            ))}
                            <span className="star-rating-text">{agentRating} / 5</span>
                          </div>

                          <label className="review-comment-label">
                            <span>Feedback</span>
                            <textarea
                              rows="3"
                              maxLength={500}
                              placeholder="How was your delivery experience?"
                              value={agentComment}
                              onChange={(e) => setAgentComment(e.target.value)}
                              required
                            />
                          </label>

                          <button
                            type="submit"
                            className="primary-btn small-btn"
                            disabled={agentReviewSubmitting}
                          >
                            {agentReviewSubmitting ? 'Submitting...' : 'Submit Delivery Review'}
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    <p className="empty-text agent-review-wait-note">
                      Delivery agent rating &amp; feedback will be enabled once your order is
                      delivered.
                    </p>
                  )}
                </>
              ) : (
                <p className="empty-text">
                  A delivery partner has not been assigned to this order yet.
                </p>
              )}
            </section>

            <section className="order-detail-card">
              <h2>Payment Summary</h2>
              {payment ? (
                <div className="detail-kv-list">
                  <div>
                    <span>Method</span>
                    <strong>{payment.method}</strong>
                  </div>
                  <div>
                    <span>Status</span>
                    <strong className="pay-status-inline">{payment.status}</strong>
                  </div>
                  <div>
                    <span>Reference</span>
                    <strong>{payment.provider_ref}</strong>
                  </div>
                  {payment.upi_vpa && (
                    <div>
                      <span>Merchant UPI</span>
                      <strong>{payment.upi_vpa}</strong>
                    </div>
                  )}
                  <div>
                    <span>Amount</span>
                    <strong>₹{payment.amount.toFixed(2)}</strong>
                  </div>
                </div>
              ) : (
                <p className="empty-text">Payment details synced with order #{selectedOrder.id}.</p>
              )}
            </section>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="home-main profile-page-main orders-page-main">
      <div className="orders-page-topbar">
        <div className="page-breadcrumb-row">
          <button type="button" className="outline-btn small-btn" onClick={onBackHome}>
            ← Back to Home
          </button>
          <div>
            <h1>My Orders ({orders.length})</h1>
            <p className="section-hint">
              Track live order status or select any order to view full item and payment details
            </p>
          </div>
        </div>

        <button type="button" className="outline-btn small-btn" onClick={onRefresh}>
          Refresh Orders
        </button>
      </div>

      {/* Filter Pills */}
      <div className="category-switcher" role="tablist" aria-label="Filter orders by status">
        {[
          { key: 'ALL', label: 'All Orders' },
          { key: 'ACTIVE', label: 'Active' },
          { key: 'DELIVERED', label: 'Delivered' },
          { key: 'CANCELLED', label: 'Cancelled' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.key}
            className={`category-tab-pill ${statusFilter === tab.key ? 'active' : ''}`}
            onClick={() => setStatusFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="empty-box orders-empty-box">
          <p>
            {orders.length === 0
              ? 'You have not placed any orders yet.'
              : 'No orders match the selected status filter.'}
          </p>
          {orders.length === 0 && (
            <button type="button" className="primary-btn small-btn" onClick={onBrowseMenu}>
              Explore Menu →
            </button>
          )}
        </div>
      ) : (
        <div className="orders-page-list">
          {filteredOrders.map((order) => {
            const currentIdx = orderSteps.findIndex((s) => s.key === order.status)
            const payment = paymentsByOrder[order.id]
            const firstItem = order.items[0]

            return (
              <article
                key={order.id}
                className="order-list-card"
                onClick={() => onSelectOrder(order.id)}
              >
                <div className="order-list-main">
                  {firstItem && (
                    <img
                      src={getDishImage(firstItem.dish_name, '')}
                      alt={firstItem.dish_name}
                      className="order-list-thumb"
                    />
                  )}
                  <div className="order-list-body">
                    <div className="order-track-top">
                      <div>
                        <strong className="order-num-title">{order.order_number}</strong>
                        <span className="order-date-sub">
                          {formatDateTime(order.created_at)}
                        </span>
                      </div>
                      <span className={`order-status-tag status-${order.status.toLowerCase()}`}>
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <p className="order-items-line">
                      {order.items.map((i) => `${i.quantity}× ${i.dish_name}`).join(', ')}
                    </p>

                    <div className="order-list-meta-row">
                      <span>
                        <strong>Total:</strong> ₹{order.total_amount.toFixed(2)}
                      </span>
                      {payment && (
                        <span>
                          <strong>Payment:</strong> {payment.method} ·{' '}
                          <span className="pay-status-inline">{payment.status}</span>
                        </span>
                      )}
                      <span>
                        <strong>Deliver to:</strong> {order.delivery_address}
                      </span>
                    </div>

                    {order.status !== 'CANCELLED' && (
                      <div className="order-progress" aria-label="Order progress">
                        {orderSteps.map((step, idx) => (
                          <div
                            key={step.key}
                            className={`progress-step ${idx <= currentIdx ? 'done' : ''}`}
                          >
                            <span className="progress-dot" />
                            <span className="progress-label">{step.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="order-list-actions">
                  <button
                    type="button"
                    className="outline-btn small-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelectOrder(order.id)
                    }}
                  >
                    View Details →
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
