const MENU_API_BASE = import.meta.env.VITE_MENU_API_URL || '/menu-api'

export async function fetchMenuCategories(vegFilter = null) {
  const query = vegFilter === null ? '' : `?veg=${vegFilter}`
  const response = await fetch(`${MENU_API_BASE}/menu/categories${query}`)
  const data = await response.json().catch(() => [])
  if (!response.ok) {
    throw new Error(data.detail || 'Failed to load menu.')
  }
  return data
}

export async function fetchDishReviews(dishId) {
  const response = await fetch(`${MENU_API_BASE}/menu/dishes/${dishId}/reviews`)
  const data = await response.json().catch(() => [])
  if (!response.ok) {
    throw new Error(data.detail || 'Failed to load reviews.')
  }
  return data
}

export async function createDishReview(dishId, payload) {
  const response = await fetch(`${MENU_API_BASE}/menu/dishes/${dishId}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.detail || 'Failed to submit review.')
  }
  return data
}
