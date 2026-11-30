export default function CheckoutPage({
  items,
  totalAmount,
  isDirectBuy,
  addresses,
  selectedAddressId,
  showAddAddressForm,
  isBlocked,
  checkoutError,
  savingProfile,
  placingOrder,
  firstName,
  lastName,
  addressLine,
  town,
  landmark,
  paymentMethod,
  upiRef,
  getDishImage,
  onBack,
  onUpdateDirectQty,
  onToggleAddAddress,
  onSelectAddress,
  onSetFirstName,
  onSetLastName,
  onSetAddressLine,
  onSetTown,
  onSetLandmark,
  onSaveAddress,
  onSetPaymentMethod,
  onSetUpiRef,
  onSubmitCheckout,
}) {
  return (
    <main className="home-main profile-page-main">
      <div className="checkout-header-bar">
        <div className="page-breadcrumb-row">
          <button type="button" className="outline-btn small-btn" onClick={onBack}>
            {isDirectBuy ? '← Back to Menu' : '← Back to Cart'}
          </button>
          <div>
            <div className="checkout-mode-row">
              <h1>Checkout</h1>
              <span className="pill-badge">
                {isDirectBuy ? '⚡ Direct Buy Now' : '🛒 Cart Checkout'}
              </span>
            </div>
            <p className="section-hint">
              {isDirectBuy
                ? 'Express checkout for this item without modifying your cart'
                : 'Choose delivery address, select payment & confirm your cart order'}
            </p>
          </div>
        </div>

        <div className="checkout-steps-pill" aria-label="Checkout progress">
          <span className="step-done">{isDirectBuy ? '1. Buy Now' : '1. Cart'}</span>
          <span>→</span>
          <span className="step-active">2. Checkout</span>
          <span>→</span>
          <span>3. Confirmed</span>
        </div>
      </div>

      {isBlocked && (
        <div className="alert error blocked-banner" role="alert">
          Your account has been blocked by QISSA Admin. Ordering is currently disabled.
        </div>
      )}

      {checkoutError && (
        <div className="alert error" role="alert">
          {checkoutError}
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty-box orders-empty-box">
          <p>No items selected for checkout.</p>
          <button type="button" className="primary-btn small-btn" onClick={onBack}>
            {isDirectBuy ? 'Browse Menu' : 'Go to Cart'}
          </button>
        </div>
      ) : (
        <div className="checkout-layout">
          <div className="checkout-left-stack">
            {/* Address Selection Side */}
            <section className="profile-panel">
              <div className="panel-top-row">
                <h2>1. Delivery Address</h2>
                <button
                  type="button"
                  className="outline-btn small-btn"
                  onClick={onToggleAddAddress}
                >
                  {showAddAddressForm ? 'Cancel' : '+ Add New Address'}
                </button>
              </div>

              {addresses.length === 0 && !showAddAddressForm ? (
                <div className="empty-address-box">
                  <p className="empty-text">No saved delivery address found.</p>
                  <button
                    type="button"
                    className="primary-btn small-btn"
                    onClick={onToggleAddAddress}
                  >
                    + Add Address
                  </button>
                </div>
              ) : (
                <div className="address-select-list">
                  {addresses.map((addr) => {
                    const isSelected = selectedAddressId === addr.id
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        className={`address-select-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => onSelectAddress(addr.id)}
                      >
                        <div className="address-card-top">
                          <strong>
                            {addr.first_name} {addr.last_name}
                          </strong>
                          <span className="address-radio">
                            {isSelected ? 'Selected ✓' : 'Select'}
                          </span>
                        </div>
                        <span className="address-card-line">
                          {addr.address_line}, {addr.town}
                          {addr.landmark ? ` (Near ${addr.landmark})` : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {showAddAddressForm && (
                <form onSubmit={onSaveAddress} className="checkout-form add-address-inline">
                  <h3>Add New Address</h3>
                  <div className="form-row-2">
                    <div>
                      <label className="field-label" htmlFor="chk-first-name">
                        First Name
                      </label>
                      <input
                        id="chk-first-name"
                        type="text"
                        placeholder="First name"
                        value={firstName}
                        onChange={(e) => onSetFirstName(e.target.value)}
                        disabled={savingProfile || isBlocked}
                        required
                      />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="chk-last-name">
                        Last Name
                      </label>
                      <input
                        id="chk-last-name"
                        type="text"
                        placeholder="Last name"
                        value={lastName}
                        onChange={(e) => onSetLastName(e.target.value)}
                        disabled={savingProfile || isBlocked}
                      />
                    </div>
                  </div>

                  <label className="field-label" htmlFor="chk-addr-line">
                    Address
                  </label>
                  <input
                    id="chk-addr-line"
                    type="text"
                    placeholder="House / Flat No., Street"
                    value={addressLine}
                    onChange={(e) => onSetAddressLine(e.target.value)}
                    disabled={savingProfile || isBlocked}
                    required
                  />

                  <label className="field-label" htmlFor="chk-town">
                    Town
                  </label>
                  <input
                    id="chk-town"
                    type="text"
                    placeholder="Town / City"
                    value={town}
                    onChange={(e) => onSetTown(e.target.value)}
                    disabled={savingProfile || isBlocked}
                    required
                  />

                  <label className="field-label" htmlFor="chk-landmark">
                    Landmark
                  </label>
                  <input
                    id="chk-landmark"
                    type="text"
                    placeholder="Nearby landmark"
                    value={landmark}
                    onChange={(e) => onSetLandmark(e.target.value)}
                    disabled={savingProfile || isBlocked}
                  />

                  <button
                    type="submit"
                    className="primary-btn full-width"
                    disabled={savingProfile || isBlocked}
                  >
                    {savingProfile ? 'Saving...' : 'Save Address'}
                  </button>
                </form>
              )}
            </section>

            {/* Payment Method Section */}
            <section className="profile-panel">
              <h2>2. Payment Method</h2>
              <div className="payment-selector" role="group" aria-label="Payment method">
                <button
                  type="button"
                  className={`pay-option ${paymentMethod === 'COD' ? 'active' : ''}`}
                  onClick={() => onSetPaymentMethod('COD')}
                >
                  Cash on Delivery
                </button>
                <button
                  type="button"
                  className={`pay-option ${paymentMethod === 'UPI' ? 'active' : ''}`}
                  onClick={() => onSetPaymentMethod('UPI')}
                >
                  UPI (9946150870)
                </button>
              </div>

              {paymentMethod === 'UPI' && (
                <div className="upi-box">
                  <p className="upi-line">
                    Pay <strong>₹{totalAmount.toFixed(2)}</strong> to UPI Number:{' '}
                    <strong>9946150870</strong> (<code>9946150870@upi</code>)
                  </p>
                  <a
                    href={`upi://pay?pa=9946150870@upi&pn=QISSA%20Restaurant&am=${totalAmount}&cu=INR`}
                    className="outline-btn small-btn full-width"
                  >
                    Pay with UPI App →
                  </a>
                  <input
                    type="text"
                    placeholder="UPI Transaction / UTR Ref (optional)"
                    value={upiRef}
                    onChange={(e) => onSetUpiRef(e.target.value)}
                    disabled={placingOrder}
                  />
                </div>
              )}
            </section>
          </div>

          <aside className="profile-panel summary-panel">
            <h2>Order Summary</h2>
            <div className="checkout-summary-items">
              {items.map((item) => (
                <div key={item.name} className="checkout-summary-item">
                  <img
                    src={getDishImage(item.name, '')}
                    alt={item.name}
                    className="checkout-item-thumb"
                  />
                  <div className="checkout-item-meta">
                    <strong>{item.name}</strong>
                    {isDirectBuy && onUpdateDirectQty ? (
                      <div className="qty-control compact-qty">
                        <button
                          type="button"
                          onClick={() => onUpdateDirectQty(item.name, -1)}
                          disabled={item.qty <= 1}
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          −
                        </button>
                        <span>{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateDirectQty(item.name, 1)}
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span>
                        {item.qty} × ₹{item.price}
                      </span>
                    )}
                  </div>
                  <strong>₹{(item.price * item.qty).toFixed(2)}</strong>
                </div>
              ))}
            </div>

            <div className="order-total-summary">
              <span>Delivery Fee</span>
              <span>FREE</span>
            </div>
            <div className="cart-total-row">
              <span>Total</span>
              <strong>₹{totalAmount.toFixed(2)}</strong>
            </div>
            <form onSubmit={onSubmitCheckout}>
              <button
                type="submit"
                className="primary-btn full-width"
                disabled={placingOrder || isBlocked || items.length === 0}
              >
                {isBlocked
                  ? 'Account Blocked'
                  : placingOrder
                    ? 'Placing Order...'
                    : paymentMethod === 'UPI'
                      ? `Confirm UPI & Place Order (₹${totalAmount})`
                      : `Place COD Order (₹${totalAmount})`}
              </button>
            </form>
          </aside>
        </div>
      )}
    </main>
  )
}
