export default function OrderConfirmedPage({
  order,
  payment,
  getDishImage,
  onTrackOrder,
  onContinueMenu,
}) {
  if (!order) {
    return (
      <main className="home-main profile-page-main">
        <div className="empty-box orders-empty-box">
          <p>No recent order confirmation found.</p>
          <button type="button" className="primary-btn small-btn" onClick={onContinueMenu}>
            Browse Menu →
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="home-main profile-page-main confirmed-page-main">
      {/* Celebratory Banner */}
      <section className="confirmed-hero-card">
        <div className="confirmed-check-circle" aria-hidden="true">
          ✓
        </div>
        <span className="pill-badge">ORDER CONFIRMED</span>
        <h1>Thank You! Your Order Is Confirmed.</h1>
        <p className="confirmed-subtext">
          Order <strong>{order.order_number}</strong> has been received by the QISSA kitchen and
          is being queued for fresh preparation.
        </p>

        <div className="confirmed-pill-row">
          <span className="confirmed-info-chip">
            Order No: <strong>{order.order_number}</strong>
          </span>
          <span className="confirmed-info-chip">
            Status: <strong>{order.status.replace(/_/g, ' ')}</strong>
          </span>
          {payment && (
            <span className="confirmed-info-chip">
              Payment: <strong>{payment.method} · {payment.status}</strong>
            </span>
          )}
        </div>

        <div className="confirmed-actions-row">
          <button
            type="button"
            className="primary-btn"
            onClick={() => onTrackOrder(order.id)}
          >
            Track Order Details →
          </button>
          <button
            type="button"
            className="outline-btn"
            onClick={onContinueMenu}
          >
            Continue Browsing Menu
          </button>
        </div>
      </section>

      {/* Order & Delivery Summary */}
      <div className="order-details-grid">
        <section className="order-detail-card">
          <h2>Items Ordered ({order.items.length})</h2>
          <div className="order-items-breakdown">
            {order.items.map((item) => (
              <div key={item.id} className="order-item-row">
                <img
                  src={getDishImage(item.dish_name, '')}
                  alt={item.dish_name}
                  className="order-item-thumb"
                />
                <div className="order-item-info">
                  <strong>{item.dish_name}</strong>
                  <span className="order-item-meta">
                    {item.quantity} × ₹{item.unit_price.toFixed(2)}
                  </span>
                </div>
                <div className="order-item-right">
                  <strong>₹{(item.unit_price * item.quantity).toFixed(2)}</strong>
                </div>
              </div>
            ))}
          </div>

          <div className="order-total-summary">
            <span>Delivery Fee</span>
            <span>FREE</span>
          </div>
          <div className="order-total-summary grand">
            <strong>Total {payment?.status === 'PAID' ? 'Paid' : 'Payable'}</strong>
            <strong>₹{order.total_amount.toFixed(2)}</strong>
          </div>
        </section>

        <div className="order-side-stack">
          <section className="order-detail-card">
            <h2>Delivery Details</h2>
            <div className="detail-kv-list">
              <div>
                <span>Customer</span>
                <strong>{order.customer_name}</strong>
              </div>
              <div>
                <span>Phone</span>
                <strong>{order.customer_phone}</strong>
              </div>
              <div>
                <span>Address</span>
                <strong>{order.delivery_address}</strong>
              </div>
            </div>
          </section>

          {payment && (
            <section className="order-detail-card">
              <h2>Payment Receipt</h2>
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
                    <span>UPI VPA</span>
                    <strong>{payment.upi_vpa}</strong>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
