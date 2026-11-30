const PAYMENT_API_BASE = import.meta.env.VITE_PAYMENT_API_URL || '/payment-api'

async function paymentRequest(path, options = {}) {
  const response = await fetch(`${PAYMENT_API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.detail || 'Payment request failed.')
  }
  return data
}

export function chargePayment(payload) {
  return paymentRequest('/payments/charge', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchPaymentByOrder(orderId) {
  return paymentRequest(`/payments/order/${orderId}`)
}
