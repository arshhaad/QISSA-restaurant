const NOTIFICATION_API_BASE = import.meta.env.VITE_NOTIFICATION_API_URL || '/notification-api'

async function notificationRequest(path, options = {}) {
  const response = await fetch(`${NOTIFICATION_API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.detail || 'Notification request failed.')
  }
  return data
}

export function fetchNotifications(phoneNumber) {
  return notificationRequest(`/notifications?phone=${encodeURIComponent(phoneNumber)}`)
}

export function markNotificationRead(id) {
  return notificationRequest(`/notifications/${id}/read`, { method: 'PATCH' })
}

export function markAllNotificationsRead(phoneNumber) {
  return notificationRequest(`/notifications/mark-all-read?phone=${encodeURIComponent(phoneNumber)}`, {
    method: 'POST',
  })
}
