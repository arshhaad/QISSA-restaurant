const ORDER_API_BASE = import.meta.env.VITE_ORDER_API_URL || '/order-api'

async function orderRequest(path, options = {}) {
  const response = await fetch(`${ORDER_API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail[0]?.msg || 'Order validation error'
      : data.detail
    throw new Error(detail || 'Order request failed.')
  }
  return data
}

export function placeOrder(payload) {
  return orderRequest('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchOrdersByPhone(phoneNumber) {
  return orderRequest(`/orders?phone=${encodeURIComponent(phoneNumber)}`)
}
