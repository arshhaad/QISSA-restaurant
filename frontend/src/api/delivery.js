const DELIVERY_API_BASE = import.meta.env.VITE_DELIVERY_API_URL || '/delivery-api/delivery'

async function deliveryRequest(path, options = {}, token = null) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${DELIVERY_API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail[0]?.msg || 'Delivery request failed.'
      : data.detail
    const error = new Error(detail || 'Delivery request failed.')
    error.status = response.status
    throw error
  }
  return data
}

// Customer Review endpoints
export async function fetchOrderDeliveryReview(orderId) {
  try {
    return await deliveryRequest(`/reviews/order/${orderId}`)
  } catch (err) {
    if (err?.status === 404) return null
    throw err
  }
}

export function submitDeliveryReview(payload) {
  return deliveryRequest('/reviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

// Delivery Agent Portal (/agent) endpoints
export function requestAgentOtp(phoneNumber) {
  return deliveryRequest('/portal/request-otp', {
    method: 'POST',
    body: JSON.stringify({ phone_number: phoneNumber }),
  })
}

export function verifyAgentOtp(phoneNumber, otp) {
  return deliveryRequest('/portal/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ phone_number: phoneNumber, otp }),
  })
}

export function fetchAgentPortalMe(token) {
  return deliveryRequest('/portal/me', {}, token)
}

export function updateAgentAvailability(token, isAvailable) {
  return deliveryRequest(
    `/portal/availability?is_available=${isAvailable ? 'true' : 'false'}`,
    { method: 'PATCH' },
    token
  )
}

export function deliverAgentOrder(token, orderId) {
  return deliveryRequest(
    `/portal/orders/${orderId}/deliver`,
    { method: 'POST' },
    token
  )
}
