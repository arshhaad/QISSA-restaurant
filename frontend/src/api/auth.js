const API_BASE = import.meta.env.VITE_AUTH_API_URL || '/api'

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    })
  } catch {
    const netErr = new Error(
      'Unable to reach the server. Please check that the backend services are running.'
    )
    netErr.status = 0
    throw netErr
  }

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail[0]?.msg || 'Validation error'
      : data.detail
    const fallback =
      response.status >= 500
        ? 'Auth service is unavailable right now. Please make sure the backend servers are running.'
        : 'Request failed. Please try again.'
    const err = new Error(detail || fallback)
    err.status = response.status
    throw err
  }
  return data
}

export function requestOtp(phoneNumber) {
  return request('/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ phone_number: phoneNumber }),
  })
}

export function verifyOtp(phoneNumber, otp) {
  return request('/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ phone_number: phoneNumber, otp }),
  })
}

export function fetchCurrentUser(token) {
  return request('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  })
}
