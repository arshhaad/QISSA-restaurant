const API_BASE = import.meta.env.VITE_ADMIN_API_URL || '/api/admin'

async function apiRequest(path, token, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }
  if (token) {
    headers.Authorization = `Token ${token}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = data.detail || Object.values(data).flat().join(' ')
    throw new Error(detail || 'Request failed.')
  }
  return data
}

export function adminLogin(username, password) {
  return apiRequest('/login/', null, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function fetchAdminMe(token) {
  return apiRequest('/me/', token)
}

// Service 1: Menu & Categories
export const fetchCategories = (token) => apiRequest('/menu/categories/', token)
export const createCategory = (token, payload) =>
  apiRequest('/menu/categories/', token, {
    method: 'POST',
    body: JSON.stringify(typeof payload === 'string' ? { name: payload } : payload),
  })
export const updateCategory = (token, id, payload) =>
  apiRequest(`/menu/categories/${id}/`, token, { method: 'PATCH', body: JSON.stringify(payload) })
export const deleteCategory = (token, id) =>
  apiRequest(`/menu/categories/${id}/`, token, { method: 'DELETE' })

export const fetchFoodItems = (token) => apiRequest('/menu/items/', token)
export const createFoodItem = (token, payload) =>
  apiRequest('/menu/items/', token, { method: 'POST', body: JSON.stringify(payload) })
export const updateFoodItem = (token, id, payload) =>
  apiRequest(`/menu/items/${id}/`, token, { method: 'PATCH', body: JSON.stringify(payload) })
export const deleteFoodItem = (token, id) =>
  apiRequest(`/menu/items/${id}/`, token, { method: 'DELETE' })

// Service 2: Orders
export const fetchOrders = (token) => apiRequest('/orders/', token)
export const updateOrderStatus = (token, id, status, extra = {}) =>
  apiRequest(`/orders/${id}/`, token, { method: 'PATCH', body: JSON.stringify({ status, ...extra }) })

// Service 3: Customers & Sales Reports
export const fetchCustomers = (token) => apiRequest('/crm/customers/', token)
export const createCustomer = (token, payload) =>
  apiRequest('/crm/customers/', token, { method: 'POST', body: JSON.stringify(payload) })
export const updateCustomer = (token, id, payload) =>
  apiRequest(`/crm/customers/${id}/`, token, { method: 'PATCH', body: JSON.stringify(payload) })
export const deleteCustomer = (token, id) =>
  apiRequest(`/crm/customers/${id}/`, token, { method: 'DELETE' })
export const fetchSalesReport = (token) => apiRequest('/crm/sales-report/', token)

// Service 4: Delivery Agents
export const fetchDeliveryAgents = (token) => apiRequest('/delivery/agents/', token)
export const createDeliveryAgent = (token, payload) =>
  apiRequest('/delivery/agents/', token, { method: 'POST', body: JSON.stringify(payload) })
export const fetchDeliveryAgentDetail = (token, id) =>
  apiRequest(`/delivery/agents/${id}/`, token)
export const updateDeliveryAgent = (token, id, payload) =>
  apiRequest(`/delivery/agents/${id}/`, token, { method: 'PATCH', body: JSON.stringify(payload) })
export const deleteDeliveryAgent = (token, id) =>
  apiRequest(`/delivery/agents/${id}/`, token, { method: 'DELETE' })
export const addAgentWalletTx = (token, agentId, payload) =>
  apiRequest(`/delivery/agents/${agentId}/wallet/`, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
export const fetchDeliveryReviews = (token, agentId = null) =>
  apiRequest(`/delivery/reviews/${agentId ? `?agent_id=${agentId}` : ''}`, token)
export const assignOrderToAgent = (token, orderId, deliveryAgentId) =>
  apiRequest(`/delivery/orders/${orderId}/assign/`, token, {
    method: 'POST',
    body: JSON.stringify({ delivery_agent_id: deliveryAgentId || null }),
  })
