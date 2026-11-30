const USER_API_BASE = import.meta.env.VITE_USER_API_URL || '/user-api'

async function userRequest(path, options = {}) {
  const response = await fetch(`${USER_API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.detail || 'User profile request failed.')
  }
  return data
}

export function fetchProfileByPhone(phoneNumber) {
  return userRequest(`/users/by-phone/${encodeURIComponent(phoneNumber)}`)
}

export function saveUserProfile(payload) {
  return userRequest('/users/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function fetchAddresses(phoneNumber) {
  return userRequest(`/users/addresses?phone=${encodeURIComponent(phoneNumber)}`)
}

export function addAddress(payload) {
  return userRequest('/users/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteAddress(addressId) {
  return userRequest(`/users/addresses/${addressId}`, {
    method: 'DELETE',
  })
}
