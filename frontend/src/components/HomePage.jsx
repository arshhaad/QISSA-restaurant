import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createDishReview, fetchDishReviews } from '../api/menu'
import CategoryPage from './CategoryPage'
import CheckoutPage from './CheckoutPage'
import OrderConfirmedPage from './OrderConfirmedPage'
import OrdersPage from './OrdersPage'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notifications'
import { fetchOrdersByPhone, placeOrder } from '../api/orders'
import { chargePayment, fetchPaymentByOrder } from '../api/payments'
import {
  addAddress,
  deleteAddress,
  fetchAddresses,
  fetchProfileByPhone,
  saveUserProfile,
} from '../api/users'
import alfahamMandhiImg from '../assets/alfaham-mandhi.jpg'
import broastImg from '../assets/broast.jpg'
import energyDrinksImg from '../assets/energy-drinks.jpg'
import juiceImg from '../assets/juice.jpg'
import madghoutImg from '../assets/madghout.jpg'
import mandhiPlatterImg from '../assets/mandhi-platter.jpg'
import shawaiImg from '../assets/shawai.jpg'

const CATEGORY_IMAGES = {
  Mandhi: mandhiPlatterImg,
  Madghout: madghoutImg,
  Alfaham: alfahamMandhiImg,
  Shawai: shawaiImg,
  Broast: broastImg,
  Juice: juiceImg,
  'Energy Drinks': energyDrinksImg,
}

const BEST_SELLERS = [
  { id: 'bs-1', name: 'Chicken Mandhi', category: 'Mandhi', is_veg: false, image: mandhiPlatterImg },
  { id: 'bs-2', name: 'Peri Peri Alfaham', category: 'Alfaham', is_veg: false, image: alfahamMandhiImg },
  { id: 'bs-3', name: 'Mutton Madghout', category: 'Madghout', is_veg: false, image: madghoutImg },
  { id: 'bs-4', name: 'Fresh Lime Mint Cooler', category: 'Juice', is_veg: true, image: juiceImg },
]

const SPECIAL_OFFERS = [
  {
    code: 'QISSA20',
    title: '20% OFF Family Mandhi',
    description: 'Flat 20% off on Full Chicken Mandhi & Mutton Mandhi platters.',
  },
  {
    code: 'COMBO99',
    title: 'Alfaham + Juice Combo',
    description: 'Pair any Charcoal Alfaham with a Fresh Lime Mint Cooler.',
  },
  {
    code: 'FREEDEL',
    title: 'Free Express Delivery',
    description: 'Zero delivery fee on all direct web orders.',
  },
]

const CHEF_SPECIALS = [
  {
    name: 'QISSA Royal Alfaham Mandhi',
    tag: "Chef's Signature",
    is_veg: false,
    description: 'Charcoal-grilled spiced chicken layered over saffron basmati rice.',
  },
  {
    name: 'Chicken 65 Mandhi',
    tag: 'Crowd Favorite',
    is_veg: false,
    description: 'Crispy spiced Chicken 65 paired with aromatic Mandhi rice and salata.',
  },
  {
    name: 'Hashi Madghout',
    tag: 'Slow Pressure Cooked',
    is_veg: false,
    description: 'Traditional Arabian pressure-cooked rice infused with whole spices.',
  },
]

const REVIEWS = [
  {
    name: 'Ameen K.',
    rating: '5.0',
    comment: 'Best Chicken Mandhi in town. Rice is fragrant and the meat falls right off the bone.',
  },
  {
    name: 'Sneha R.',
    rating: '4.9',
    comment: 'Loved the Peri Peri Alfaham and Fresh Lime Mint. Clean packaging and fast service.',
  },
  {
    name: 'Faisal M.',
    rating: '5.0',
    comment: 'Authentic taste and generous portions. Mutton Madghout is a must-try.',
  },
]

const ORDER_STEPS = [
  { key: 'PENDING', label: 'Pending' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY', label: 'Ready' },
  { key: 'ON_THE_WAY', label: 'On The Way' },
  { key: 'DELIVERED', label: 'Delivered' },
]

function getDishPrice(dishName) {
  const lower = (dishName || '').toLowerCase()
  if (lower.includes('full')) return 460
  if (lower.includes('mutton') || lower.includes('hashi')) return 380
  if (lower.includes('8 pc') || lower.includes('family')) return 520
  if (lower.includes('alfaham') || lower.includes('madghout') || lower.includes('beef') || lower.includes('fish')) return 270
  if (lower.includes('mandhi') || lower.includes('shawai') || lower.includes('broast')) return 240
  if (lower.includes('energy')) return 110
  if (lower.includes('juice') || lower.includes('cooler') || lower.includes('shake') || lower.includes('smoothie')) return 85
  return 220
}

function getDefaultDishImage(dishName, categoryName) {
  const lower = (dishName || '').toLowerCase()
  if (lower.includes('alfaham')) return alfahamMandhiImg
  if (lower.includes('madghout')) return madghoutImg
  if (lower.includes('shawai')) return shawaiImg
  if (lower.includes('broast')) return broastImg
  if (lower.includes('energy')) return energyDrinksImg
  if (lower.includes('juice') || lower.includes('cooler') || lower.includes('shake') || lower.includes('smoothie')) return juiceImg
  if (lower.includes('mandhi')) return mandhiPlatterImg
  return CATEGORY_IMAGES[categoryName] || mandhiPlatterImg
}

function getDefaultDishDescription(dishName, categoryName) {
  const cat = (categoryName || '').toLowerCase()
  if (cat.includes('mandhi')) {
    return `${dishName} is slow-cooked with aged saffron basmati rice, whole Arabian spices, roasted nuts, and served with signature tomato salata and garlic dip.`
  }
  if (cat.includes('madghout')) {
    return `${dishName} is pressure-cooked in rich spiced broth with aromatic basmati rice, caramelized onions, and tender meat for deep traditional flavor.`
  }
  if (cat.includes('alfaham')) {
    return `${dishName} is marinated in hand-ground Arabian spices and charcoal-grilled over glowing embers, served with garlic sauce and warm kuboos.`
  }
  if (cat.includes('shawai')) {
    return `${dishName} is rotisserie-roasted to golden perfection with garlic-herb basting, served hot with pickles and creamy garlic dip.`
  }
  if (cat.includes('broast')) {
    return `${dishName} features crunchy golden-fried seasoned chicken served alongside crispy fries and signature garlic sauce.`
  }
  if (cat.includes('juice') || cat.includes('energy')) {
    return `${dishName} is served chilled over ice for an instant, refreshing pairing with QISSA grills and platters.`
  }
  return `${dishName} is freshly prepared in the QISSA kitchen using authentic spices and premium ingredients.`
}

export function QissaLogo() {
  return (
    <span className="qissa-logo" aria-label="QISSA">
      QISSA
    </span>
  )
}

export default function HomePage({ user, categories, menuError, onLogout }) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState(null)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [selectedProductImageIdx, setSelectedProductImageIdx] = useState(0)
  const [previousPage, setPreviousPage] = useState('home')
  const [productQty, setProductQty] = useState(1)
  const [dishReviews, setDishReviews] = useState([])
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)
  const [cart, setCart] = useState([])
  const [directCheckoutItems, setDirectCheckoutItems] = useState(null)
  const [addedProductToast, setAddedProductToast] = useState('')
  const [activePage, setActivePage] = useState('home') // 'home' | 'category' | 'product' | 'orders' | 'profile' | 'cart' | 'checkout' | 'order-confirmed'
  const [selectedOrderId, setSelectedOrderId] = useState(null)
  const [confirmedOrder, setConfirmedOrder] = useState(null)
  const [confirmedPayment, setConfirmedPayment] = useState(null)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifFilter, setNotifFilter] = useState('all') // 'all' | 'unread' | 'read'
  const [notifications, setNotifications] = useState([])
  const notifMenuRef = useRef(null)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const profileMenuRef = useRef(null)
  const [orders, setOrders] = useState([])
  const [isBlocked, setIsBlocked] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [addresses, setAddresses] = useState([])
  const [selectedAddressId, setSelectedAddressId] = useState(null)
  const [showAddAddressForm, setShowAddAddressForm] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [addressLine, setAddressLine] = useState('')
  const [town, setTown] = useState('')
  const [landmark, setLandmark] = useState('')
  const [profileTab, setProfileTab] = useState('profile') // 'profile' | 'address'
  const [profileSavedMsg, setProfileSavedMsg] = useState('')
  const [profileError, setProfileError] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('COD') // 'COD' | 'UPI'
  const [upiRef, setUpiRef] = useState('')
  const [paymentsByOrder, setPaymentsByOrder] = useState({})
  const [checkoutError, setCheckoutError] = useState('')
  const [placingOrder, setPlacingOrder] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const loadProfile = useCallback(async () => {
    try {
      const [profile, addrList] = await Promise.all([
        fetchProfileByPhone(user.phone_number),
        fetchAddresses(user.phone_number),
      ])
      setIsBlocked(!profile.is_active)
      setCustomerName((prev) => prev || profile.name || '')
      setAddresses(addrList)
      setSelectedAddressId((prev) => {
        if (prev && addrList.some((a) => a.id === prev)) return prev
        return addrList[0]?.id ?? null
      })
    } catch {
      // Keep UI responsive if user-service is temporarily unavailable
    }
  }, [user.phone_number])

  const loadOrders = useCallback(async () => {
    try {
      const list = await fetchOrdersByPhone(user.phone_number)
      setOrders(list)
      const entries = await Promise.all(
        list.map(async (order) => {
          try {
            const p = await fetchPaymentByOrder(order.id)
            return [order.id, p]
          } catch {
            return null
          }
        })
      )
      const map = {}
      entries.filter(Boolean).forEach(([id, p]) => {
        map[id] = p
      })
      setPaymentsByOrder(map)
    } catch {
      // Keep UI responsive if order-service is temporarily unavailable
    }
  }, [user.phone_number])

  const loadNotifications = useCallback(async () => {
    try {
      const list = await fetchNotifications(user.phone_number)
      setNotifications(list)
    } catch {
      // Keep UI responsive if notification-service is temporarily unavailable
    }
  }, [user.phone_number])

  useEffect(() => {
    loadProfile()
    loadOrders()
    loadNotifications()
  }, [loadProfile, loadOrders, loadNotifications])

  useEffect(() => {
    const timer = setInterval(() => {
      loadNotifications()
      if (activePage === 'orders') {
        loadOrders()
      }
    }, 5000)
    return () => clearInterval(timer)
  }, [activePage, loadOrders, loadNotifications])

  useEffect(() => {
    function handleOutsideClick(event) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setProfileMenuOpen(false)
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(event.target)) {
        setNotificationsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const allDishes = useMemo(
    () =>
      categories.flatMap((cat) =>
        cat.dishes.map((dish) => ({ ...dish, categoryName: cat.name }))
      ),
    [categories]
  )

  const customImageLookup = useMemo(() => {
    const dishesMap = new Map()
    const catsMap = new Map()
    const descMap = new Map()
    for (const cat of categories) {
      const catPrimary = cat.images?.[0] || cat.image_url
      if (catPrimary) catsMap.set(cat.name, catPrimary)
      for (const d of cat.dishes || []) {
        const dishPrimary = d.images?.[0] || d.image_url
        if (dishPrimary) dishesMap.set(d.name, dishPrimary)
        if (d.description) descMap.set(d.name, d.description)
      }
    }
    return { dishesMap, catsMap, descMap }
  }, [categories])

  const getDishImage = useCallback(
    (dishName, categoryName) => {
      const customDishImg = customImageLookup.dishesMap.get(dishName)
      if (customDishImg) return customDishImg
      const customCatImg = categoryName ? customImageLookup.catsMap.get(categoryName) : ''
      if (customCatImg) return customCatImg
      return getDefaultDishImage(dishName, categoryName)
    },
    [customImageLookup]
  )

  const getDishDescription = useCallback(
    (dishName, categoryName) => {
      const customDesc = customImageLookup.descMap.get(dishName)
      if (customDesc) return customDesc
      return getDefaultDishDescription(dishName, categoryName)
    },
    [customImageLookup]
  )

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return allDishes.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.categoryName.toLowerCase().includes(q)
    )
  }, [allDishes, searchQuery])

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  )

  function openCategoryPage(category) {
    if (!category) return
    setSelectedCategoryId(category.id)
    setActivePage('category')
    const slug = encodeURIComponent(category.name.toLowerCase().replace(/\s+/g, '-'))
    window.location.hash = `/category/${slug}`
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function backToCategories() {
    setActivePage('home')
    window.location.hash = '#categories'
  }

  function openOrdersPage(orderId = null) {
    loadOrders()
    setSelectedOrderId(orderId)
    setActivePage('orders')
    window.location.hash = orderId ? `/orders/${orderId}` : '/orders'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function selectOrderInPage(orderId) {
    setSelectedOrderId(orderId)
    window.location.hash = orderId ? `/orders/${orderId}` : '/orders'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleOrderAgain(order) {
    if (!order || !order.items?.length) return
    setCart((prev) => {
      const next = [...prev]
      for (const item of order.items) {
        const existing = next.find((c) => c.name === item.dish_name)
        if (existing) {
          existing.qty += item.quantity
        } else {
          next.push({
            name: item.dish_name,
            is_veg: item.is_veg,
            price: item.unit_price,
            qty: item.quantity,
          })
        }
      }
      return next
    })
    setActivePage('cart')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    function syncCategoryFromHash() {
      const hash = window.location.hash || ''
      if (hash.startsWith('#/category/')) {
        const slug = decodeURIComponent(hash.replace('#/category/', '')).toLowerCase()
        const match = categories.find(
          (c) => c.name.toLowerCase().replace(/\s+/g, '-') === slug
        )
        if (match) {
          setSelectedCategoryId(match.id)
          setActivePage('category')
        }
      } else if (hash === '#/orders') {
        setSelectedOrderId(null)
        setActivePage('orders')
      } else if (hash.startsWith('#/orders/')) {
        const idNum = Number(hash.replace('#/orders/', ''))
        if (!Number.isNaN(idNum) && idNum > 0) {
          setSelectedOrderId(idNum)
          setActivePage('orders')
        }
      } else if (hash === '#/checkout') {
        setActivePage('checkout')
      } else if (hash === '#/order-confirmed' && confirmedOrder) {
        setActivePage('order-confirmed')
      } else if (
        activePage === 'category' ||
        activePage === 'orders' ||
        activePage === 'checkout' ||
        activePage === 'order-confirmed'
      ) {
        setActivePage('home')
      }
    }
    syncCategoryFromHash()
    window.addEventListener('hashchange', syncCategoryFromHash)
    return () => window.removeEventListener('hashchange', syncCategoryFromHash)
  }, [categories, activePage, confirmedOrder])

  const canReviewSelectedProduct = useMemo(() => {
    if (!selectedProduct) return false
    return orders.some(
      (order) =>
        order.status === 'DELIVERED' &&
        order.items.some((item) => item.dish_name === selectedProduct.name)
    )
  }, [orders, selectedProduct])

  const averageProductRating = useMemo(() => {
    if (dishReviews.length === 0) return null
    const sum = dishReviews.reduce((acc, r) => acc + r.rating, 0)
    return (sum / dishReviews.length).toFixed(1)
  }, [dishReviews])

  const recommendedProducts = useMemo(() => {
    if (!selectedProduct) return []
    const sameCategory = allDishes.filter(
      (d) => d.categoryName === selectedProduct.categoryName && d.name !== selectedProduct.name
    )
    const others = allDishes.filter(
      (d) => d.categoryName !== selectedProduct.categoryName && d.name !== selectedProduct.name
    )
    return [...sameCategory, ...others].slice(0, 3)
  }, [allDishes, selectedProduct])

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  )

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart]
  )

  const readCount = useMemo(
    () => notifications.filter((n) => n.is_read).length,
    [notifications]
  )

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'unread') return notifications.filter((n) => !n.is_read)
    if (notifFilter === 'read') return notifications.filter((n) => n.is_read)
    return notifications
  }, [notifications, notifFilter])

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  )

  const checkoutItems = useMemo(
    () => directCheckoutItems ?? cart,
    [directCheckoutItems, cart]
  )

  const checkoutTotal = useMemo(
    () => checkoutItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    [checkoutItems]
  )

  function addToCart(dish, qtyToAdd = 1) {
    const price = getDishPrice(dish.name)
    setCart((prev) => {
      const existing = prev.find((item) => item.name === dish.name)
      if (existing) {
        return prev.map((item) =>
          item.name === dish.name ? { ...item, qty: item.qty + qtyToAdd } : item
        )
      }
      return [...prev, { name: dish.name, is_veg: Boolean(dish.is_veg), price, qty: qtyToAdd }]
    })
    setAddedProductToast(dish.name)
    setTimeout(() => {
      setAddedProductToast((curr) => (curr === dish.name ? '' : curr))
    }, 1200)
  }

  function handleBuyNow(dish, qtyToAdd = 1) {
    const price = getDishPrice(dish.name)
    setDirectCheckoutItems([
      {
        name: dish.name,
        is_veg: Boolean(dish.is_veg),
        price,
        qty: qtyToAdd,
      },
    ])
    setCheckoutError('')
    setShowAddAddressForm(addresses.length === 0)
    loadProfile()
    setPreviousPage(activePage === 'checkout' ? previousPage : activePage)
    setActivePage('checkout')
    window.location.hash = '/checkout'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function updateDirectQty(name, delta) {
    setDirectCheckoutItems((prev) =>
      prev
        ? prev.map((item) =>
            item.name === name ? { ...item, qty: Math.max(1, item.qty + delta) } : item
          )
        : prev
    )
  }

  async function openProductDetails(dish, categoryName) {
    const matched = allDishes.find((d) => d.name === dish.name)
    const resolvedCategory = categoryName || dish.category || matched?.categoryName || 'QISSA Special'
    const primaryImage = dish.image || getDishImage(dish.name, resolvedCategory)
    const rawImages =
      matched?.images?.length > 0
        ? matched.images
        : dish.images?.length > 0
          ? dish.images
          : [primaryImage]
    const resolved = {
      id: matched?.id ?? dish.id,
      name: dish.name,
      categoryName: resolvedCategory,
      is_veg: dish.is_veg ?? matched?.is_veg ?? false,
      price: getDishPrice(dish.name),
      image: rawImages[0] || primaryImage,
      images: rawImages.slice(0, 3),
      description: dish.description || getDishDescription(dish.name, resolvedCategory),
    }
    setPreviousPage(activePage === 'product' ? previousPage : activePage)
    setSelectedProduct(resolved)
    setSelectedProductImageIdx(0)
    setProductQty(1)
    setReviewError('')
    setReviewComment('')
    setReviewRating(5)
    setActivePage('product')
    window.scrollTo({ top: 0, behavior: 'smooth' })

    if (typeof resolved.id === 'number') {
      setReviewsLoading(true)
      try {
        const list = await fetchDishReviews(resolved.id)
        setDishReviews(list)
      } catch {
        setDishReviews([])
      } finally {
        setReviewsLoading(false)
      }
    } else {
      setDishReviews([])
    }
  }

  async function handleSubmitReview(event) {
    event.preventDefault()
    if (!selectedProduct || typeof selectedProduct.id !== 'number') return
    setReviewError('')
    if (reviewComment.trim().length < 2) {
      setReviewError('Please write a short review comment.')
      return
    }
    setSubmittingReview(true)
    try {
      const created = await createDishReview(selectedProduct.id, {
        customer_phone: user.phone_number,
        customer_name: customerName.trim() || user.phone_number,
        rating: reviewRating,
        comment: reviewComment.trim(),
      })
      setDishReviews((prev) => [created, ...prev])
      setReviewComment('')
      setReviewRating(5)
    } catch (err) {
      setReviewError(err.message)
    } finally {
      setSubmittingReview(false)
    }
  }

  async function handleSaveProfileName(event) {
    event.preventDefault()
    setProfileError('')
    setProfileSavedMsg('')
    setSavingProfile(true)
    try {
      const saved = await saveUserProfile({
        phone_number: user.phone_number,
        name: customerName.trim(),
      })
      setIsBlocked(!saved.is_active)
      setCustomerName(saved.name)
      setProfileSavedMsg('Name saved successfully.')
    } catch (err) {
      setProfileError(err.message)
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleSaveAddress(event) {
    event.preventDefault()
    setProfileError('')
    setProfileSavedMsg('')
    setCheckoutError('')
    setSavingProfile(true)
    try {
      const created = await addAddress({
        phone_number: user.phone_number,
        first_name: firstName,
        last_name: lastName,
        address_line: addressLine,
        town,
        landmark,
      })
      setAddresses((prev) => [created, ...prev])
      setSelectedAddressId(created.id)
      if (!customerName) {
        setCustomerName(`${created.first_name} ${created.last_name}`.trim())
      }
      setFirstName('')
      setLastName('')
      setAddressLine('')
      setTown('')
      setLandmark('')
      setShowAddAddressForm(false)
      setProfileSavedMsg('Address added successfully.')
    } catch (err) {
      setProfileError(err.message)
      setCheckoutError(err.message)
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleDeleteAddress(addressId) {
    setProfileError('')
    try {
      await deleteAddress(addressId)
      const remaining = addresses.filter((a) => a.id !== addressId)
      setAddresses(remaining)
      if (selectedAddressId === addressId) {
        setSelectedAddressId(remaining[0]?.id ?? null)
      }
    } catch (err) {
      setProfileError(err.message)
    }
  }

  async function handleCheckout(event) {
    event.preventDefault()
    setCheckoutError('')

    if (isBlocked) {
      setCheckoutError('Your account has been blocked by QISSA Admin.')
      return
    }
    const selectedAddr = addresses.find((a) => a.id === selectedAddressId)
    if (!selectedAddr) {
      setCheckoutError('Please select or add a delivery address.')
      return
    }

    const orderName = `${selectedAddr.first_name} ${selectedAddr.last_name}`.trim() || customerName || 'Customer'
    const orderAddress = [
      selectedAddr.address_line,
      selectedAddr.town,
      selectedAddr.landmark ? `Near ${selectedAddr.landmark}` : '',
    ]
      .filter(Boolean)
      .join(', ')

    setPlacingOrder(true)
    try {
      const order = await placeOrder({
        customer_phone: user.phone_number,
        customer_name: orderName,
        delivery_address: orderAddress,
        items: checkoutItems.map((item) => ({
          dish_name: item.name,
          is_veg: item.is_veg,
          unit_price: item.price,
          quantity: item.qty,
        })),
      })
      const payment = await chargePayment({
        order_id: order.id,
        order_number: order.order_number,
        customer_phone: user.phone_number,
        amount: order.total_amount,
        method: paymentMethod,
        upi_ref: paymentMethod === 'UPI' ? upiRef.trim() || null : null,
      })
      setConfirmedOrder(order)
      setConfirmedPayment(payment)
      if (directCheckoutItems) {
        setDirectCheckoutItems(null)
      } else {
        setCart([])
      }
      setUpiRef('')
      await loadOrders()
      await loadNotifications()
      setActivePage('order-confirmed')
      window.location.hash = '/order-confirmed'
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setCheckoutError(err.message)
    } finally {
      setPlacingOrder(false)
    }
  }

  function updateQty(name, delta) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.name === name ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    )
  }

  return (
    <div className="home-root">
      {/* 1. Navbar */}
      <header className="home-navbar">
        <div className="navbar-inner">
          <a
            href="#home-hero"
            className="nav-brand-link"
            onClick={() => setActivePage('home')}
          >
            <QissaLogo />
          </a>

          <nav className={`nav-links ${mobileNavOpen ? 'open' : ''}`} aria-label="Primary">
            <a
              href="#home-hero"
              onClick={() => {
                setActivePage('home')
                setMobileNavOpen(false)
              }}
            >
              Home
            </a>
            <a
              href="#categories"
              onClick={() => {
                setActivePage('home')
                setMobileNavOpen(false)
              }}
            >
              Menu
            </a>
            <a
              href="#/orders"
              onClick={(e) => {
                e.preventDefault()
                setMobileNavOpen(false)
                openOrdersPage()
              }}
            >
              Orders
            </a>
            <a
              href="#about"
              onClick={() => {
                setActivePage('home')
                setMobileNavOpen(false)
              }}
            >
              About
            </a>
            <a
              href="#contact"
              onClick={() => {
                setActivePage('home')
                setMobileNavOpen(false)
              }}
            >
              Contact
            </a>
          </nav>

          <div className="nav-actions">
            <a
              href="#search"
              className="nav-icon-btn"
              title="Search menu"
              aria-label="Search menu"
              onClick={() => setActivePage('home')}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </a>

            <button
              type="button"
              className="nav-icon-btn cart-icon-btn"
              onClick={() => setActivePage('cart')}
              title="Cart"
              aria-label="Open cart page"
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              {cartCount > 0 && <span className="icon-cart-badge">{cartCount}</span>}
            </button>

            <div className="notif-menu-wrap" ref={notifMenuRef}>
              <button
                type="button"
                className="nav-icon-btn cart-icon-btn"
                aria-haspopup="dialog"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  if (!notificationsOpen) loadNotifications()
                  setProfileMenuOpen(false)
                  setNotificationsOpen((open) => !open)
                }}
                title="Notifications"
                aria-label="Open notifications"
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unreadCount > 0 && <span className="icon-cart-badge">{unreadCount}</span>}
              </button>

              {notificationsOpen && (
                <div className="notif-popover" role="dialog" aria-label="Notifications">
                  <div className="notif-popover-header">
                    <strong>Notifications</strong>
                    <button
                      type="button"
                      className="notif-mark-all-pill"
                      disabled={unreadCount === 0}
                      onClick={async () => {
                        await markAllNotificationsRead(user.phone_number)
                        await loadNotifications()
                      }}
                    >
                      ✓✓ Mark read
                    </button>
                  </div>

                  <div className="notif-filter-tabs" role="tablist" aria-label="Filter notifications">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={notifFilter === 'all'}
                      className={`notif-tab-pill ${notifFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setNotifFilter('all')}
                    >
                      All ({notifications.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={notifFilter === 'unread'}
                      className={`notif-tab-pill ${notifFilter === 'unread' ? 'active' : ''}`}
                      onClick={() => setNotifFilter('unread')}
                    >
                      Unread ({unreadCount})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={notifFilter === 'read'}
                      className={`notif-tab-pill ${notifFilter === 'read' ? 'active' : ''}`}
                      onClick={() => setNotifFilter('read')}
                    >
                      Read ({readCount})
                    </button>
                  </div>

                  <div className="notif-popover-list">
                    {filteredNotifications.length === 0 ? (
                      <p className="notif-empty-state">
                        {notifications.length === 0
                          ? 'No notifications yet. Place an order to get live updates.'
                          : `No ${notifFilter} notifications.`}
                      </p>
                    ) : (
                      filteredNotifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={`notif-row ${notif.is_read ? 'read' : 'unread'}`}
                          onClick={() => {
                            setNotificationsOpen(false)
                            if (notif.order_id) {
                              openOrdersPage(notif.order_id)
                            }
                          }}
                        >
                          <div className="notif-icon-tile" aria-hidden="true">
                            <svg
                              width="17"
                              height="17"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <circle cx="12" cy="12" r="9" />
                              <polyline points="12 7 12 12 15.5 14" />
                            </svg>
                          </div>

                          <div className="notif-row-content">
                            <div className="notif-row-top">
                              <strong>{notif.title}</strong>
                              <span className="notif-row-date">
                                {new Date(notif.created_at).toLocaleDateString('en-GB')}
                              </span>
                            </div>
                            <p className="notif-row-msg">{notif.message}</p>
                            <div className="notif-row-bottom">
                              <span className={`notif-state-label ${notif.is_read ? 'read' : 'unread'}`}>
                                {notif.is_read ? 'Read' : 'Unread'}
                              </span>
                              {!notif.is_read && (
                                <button
                                  type="button"
                                  className="notif-mark-one-pill"
                                  onClick={async (e) => {
                                    e.stopPropagation()
                                    await markNotificationRead(notif.id)
                                    await loadNotifications()
                                  }}
                                >
                                  ✓ Mark as read
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="profile-menu-wrap" ref={profileMenuRef}>
              <button
                type="button"
                className="profile-pill-btn"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen((open) => !open)}
              >
                <span className="profile-pill-circle">
                  {(customerName || 'Q').trim().charAt(0).toUpperCase()}
                </span>
                <span className="profile-pill-name">
                  {customerName ? customerName.trim().split(' ')[0] : 'Profile'}
                </span>
                {unreadCount > 0 && (
                  <span className="notif-dot" title={`${unreadCount} unread notifications`} />
                )}
              </button>

              {profileMenuOpen && (
                <div className="profile-dropdown" role="menu">
                  <div className="dropdown-header">
                    <strong>{customerName || 'QISSA Guest'}</strong>
                    <span>{user.phone_number}</span>
                  </div>

                  <div className="dropdown-group">
                    <button
                      type="button"
                      className="dropdown-item"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setProfileSavedMsg('')
                        setProfileError('')
                        setProfileTab('profile')
                        loadProfile()
                        loadOrders()
                        setActivePage('profile')
                      }}
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span>My Profile</span>
                    </button>

                    <button
                      type="button"
                      className="dropdown-item"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        openOrdersPage()
                      }}
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                        <path d="m3.3 7 8.7 5 8.7-5" />
                        <path d="M12 22V12" />
                      </svg>
                      <span>My Orders</span>
                    </button>

                    <button
                      type="button"
                      className="dropdown-item"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setProfileSavedMsg('')
                        setProfileError('')
                        setProfileTab('address')
                        loadProfile()
                        setActivePage('profile')
                      }}
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                      <span>My Addresses</span>
                    </button>

                    <button
                      type="button"
                      className="dropdown-item"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        loadNotifications()
                        setNotificationsOpen(true)
                      }}
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                      </svg>
                      <span>Notifications</span>
                      {unreadCount > 0 && <span className="dropdown-badge">{unreadCount}</span>}
                    </button>
                  </div>

                  <div className="dropdown-footer">
                    <button
                      type="button"
                      className="dropdown-item"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        onLogout()
                      }}
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" x2="9" y1="12" y2="12" />
                      </svg>
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="mobile-menu-toggle"
              aria-label="Toggle navigation"
              onClick={() => setMobileNavOpen((o) => !o)}
            >
              ☰
            </button>
          </div>
        </div>
      </header>

      {activePage === 'category' && selectedCategory ? (
        <CategoryPage
          category={selectedCategory}
          categories={categories}
          allDishes={allDishes}
          bestSellers={BEST_SELLERS}
          getDishPrice={getDishPrice}
          getDishImage={getDishImage}
          getDishDescription={getDishDescription}
          onBackHome={backToCategories}
          onSelectCategory={openCategoryPage}
          onOpenProduct={openProductDetails}
          onOrderNow={handleBuyNow}
          onAddToCart={addToCart}
        />
      ) : activePage === 'orders' ? (
        <OrdersPage
          orders={orders}
          paymentsByOrder={paymentsByOrder}
          orderSteps={ORDER_STEPS}
          selectedOrderId={selectedOrderId}
          getDishImage={getDishImage}
          onSelectOrder={selectOrderInPage}
          onBackHome={() => {
            setActivePage('home')
            window.location.hash = '#home-hero'
          }}
          onRefresh={loadOrders}
          onOrderAgain={handleOrderAgain}
          onOpenDish={(dish) => openProductDetails(dish)}
          onBrowseMenu={backToCategories}
        />
      ) : activePage === 'product' && selectedProduct ? (
        <main className="home-main profile-page-main">
          <div className="page-breadcrumb-row">
            <button
              type="button"
              className="outline-btn small-btn"
              onClick={() => setActivePage(previousPage || 'home')}
            >
              ← Back
            </button>
          </div>

          <section className="product-detail-layout">
            <div className="product-detail-gallery">
              <div className="product-detail-media">
                <img
                  src={selectedProduct.images?.[selectedProductImageIdx] || selectedProduct.image}
                  alt={selectedProduct.name}
                />
              </div>
              {selectedProduct.images && selectedProduct.images.length > 1 && (
                <div className="product-thumb-strip" role="group" aria-label="Dish images">
                  {selectedProduct.images.map((imgSrc, idx) => (
                    <button
                      key={`${idx}-${imgSrc.slice(0, 24)}`}
                      type="button"
                      className={`product-thumb-btn ${
                        selectedProductImageIdx === idx ? 'active' : ''
                      }`}
                      onClick={() => setSelectedProductImageIdx(idx)}
                      aria-label={`View image ${idx + 1}`}
                    >
                      <img src={imgSrc} alt={`${selectedProduct.name} ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="product-detail-info">
              <span className="pill-badge">{selectedProduct.categoryName}</span>
              <h1>{selectedProduct.name}</h1>

              <div className="product-detail-meta">
                <strong className="product-detail-price">₹{selectedProduct.price}</strong>
                <span className="product-rating-pill">
                  ★ {averageProductRating ? `${averageProductRating} (${dishReviews.length})` : 'New'}
                </span>
              </div>

              <p className="product-detail-desc">{selectedProduct.description}</p>

              <div className="product-specs">
                <div>
                  <span>Preparation</span>
                  <strong>Freshly Cooked to Order</strong>
                </div>
                <div>
                  <span>Serving</span>
                  <strong>1–2 Persons · With Accompaniments</strong>
                </div>
              </div>

              <div className="product-detail-actions">
                <div className="qty-controls lg">
                  <button
                    type="button"
                    onClick={() => setProductQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span>{productQty}</span>
                  <button
                    type="button"
                    onClick={() => setProductQty((q) => q + 1)}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => handleBuyNow(selectedProduct, productQty)}
                >
                  Buy Now (₹{selectedProduct.price * productQty})
                </button>
                <button
                  type="button"
                  className="outline-btn"
                  onClick={() => addToCart(selectedProduct, productQty)}
                >
                  {addedProductToast === selectedProduct.name ? 'Added to Cart ✓' : '+ Add to Cart'}
                </button>
              </div>
            </div>
          </section>

          {/* Product Ratings & Reviews */}
          <section className="home-section">
            <div className="section-header">
              <div>
                <h2>Ratings &amp; Reviews ({dishReviews.length})</h2>
                <p className="section-hint">
                  {averageProductRating
                    ? `Average rating ${averageProductRating} ★ from verified deliveries`
                    : 'Be the first to review after your order is delivered'}
                </p>
              </div>
            </div>

            <div className="product-reviews-grid">
              <div className="profile-panel">
                {canReviewSelectedProduct ? (
                  <form onSubmit={handleSubmitReview} className="checkout-form">
                    <h3>Rate &amp; Review {selectedProduct.name}</h3>
                    {reviewError && (
                      <div className="alert error" role="alert">
                        {reviewError}
                      </div>
                    )}
                    <div className="star-picker" role="group" aria-label="Select star rating">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          className={`star-btn ${reviewRating >= star ? 'active' : ''}`}
                          onClick={() => setReviewRating(star)}
                        >
                          ★
                        </button>
                      ))}
                      <span className="star-label">{reviewRating} / 5</span>
                    </div>
                    <textarea
                      rows={3}
                      className="review-textarea"
                      placeholder="Share your feedback about taste, portion, and freshness..."
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      disabled={submittingReview}
                      required
                    />
                    <button
                      type="submit"
                      className="primary-btn"
                      disabled={submittingReview}
                    >
                      {submittingReview ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </form>
                ) : (
                  <div className="empty-address-box">
                    <h3>Verified Delivery Reviews</h3>
                    <p className="empty-text">
                      Once you order <strong>{selectedProduct.name}</strong> and its status reaches{' '}
                      <strong>Delivered</strong>, you can add your rating and review here.
                    </p>
                  </div>
                )}
              </div>

              <div className="reviews-feed">
                {reviewsLoading ? (
                  <p className="empty-text">Loading reviews...</p>
                ) : dishReviews.length === 0 ? (
                  <p className="empty-text">No customer reviews for this dish yet.</p>
                ) : (
                  dishReviews.map((rev) => (
                    <article key={rev.id} className="review-card">
                      <div className="review-top">
                        <strong>{rev.customer_name}</strong>
                        <span className="review-rating">★ {rev.rating}.0</span>
                      </div>
                      <p>&ldquo;{rev.comment}&rdquo;</p>
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Recommended Products */}
          <section className="home-section">
            <div className="section-header">
              <div>
                <h2>Recommended Products</h2>
                <p className="section-hint">More dishes you may enjoy</p>
              </div>
            </div>
            <div className="dish-grid-3">
              {recommendedProducts.map((item) => {
                const price = getDishPrice(item.name)
                const img = getDishImage(item.name, item.categoryName)
                return (
                  <article
                    key={item.id}
                    className="product-card"
                    onClick={() => openProductDetails(item, item.categoryName)}
                  >
                    <div className="product-card-img">
                      <img src={img} alt={item.name} loading="lazy" />
                    </div>
                    <div className="product-card-body">
                      <span className="product-card-cat">{item.categoryName}</span>
                      <h3 className="product-card-title">{item.name}</h3>
                      <div className="product-card-footer">
                        <strong className="product-price">₹{price}</strong>
                        <div className="product-card-actions">
                          <button
                            type="button"
                            className="outline-btn small-btn"
                            onClick={(e) => {
                              e.stopPropagation()
                              addToCart(item)
                            }}
                          >
                            {addedProductToast === item.name ? 'Added ✓' : '+ Cart'}
                          </button>
                          <button
                            type="button"
                            className="primary-btn small-btn"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleBuyNow(item)
                            }}
                          >
                            Buy Now
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        </main>
      ) : activePage === 'cart' ? (
        <main className="home-main profile-page-main">
          <div className="page-breadcrumb-row">
            <button
              type="button"
              className="outline-btn small-btn"
              onClick={() => setActivePage('home')}
            >
              ← Continue Browsing
            </button>
            <h1>Your Cart ({cartCount})</h1>
          </div>

          {cart.length === 0 ? (
            <div className="empty-page-card">
              <p className="empty-text">Your cart is empty. Add your favorite dishes from the menu.</p>
              <button
                type="button"
                className="primary-btn"
                onClick={() => setActivePage('home')}
              >
                Explore Menu →
              </button>
            </div>
          ) : (
            <div className="checkout-layout">
              <section className="profile-panel">
                <h2>Cart Items</h2>
                <div className="cart-items">
                  {cart.map((item) => (
                    <div key={item.name} className="cart-item">
                      <div>
                        <span className="cart-item-name">{item.name}</span>
                        <span className="cart-item-price">
                          ₹{item.price} × {item.qty} = ₹{(item.price * item.qty).toFixed(2)}
                        </span>
                      </div>
                      <div className="qty-controls">
                        <button
                          type="button"
                          onClick={() => updateQty(item.name, -1)}
                          aria-label={`Decrease ${item.name}`}
                        >
                          −
                        </button>
                        <span>{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.name, 1)}
                          aria-label={`Increase ${item.name}`}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <aside className="profile-panel summary-panel">
                <h2>Order Summary</h2>
                <div className="summary-lines">
                  <div className="summary-line">
                    <span>Items ({cartCount})</span>
                    <span>₹{cartTotal.toFixed(2)}</span>
                  </div>
                  <div className="summary-line">
                    <span>Delivery Fee</span>
                    <span>Free</span>
                  </div>
                </div>
                <div className="cart-total-row">
                  <span>Total</span>
                  <strong>₹{cartTotal.toFixed(2)}</strong>
                </div>
                <button
                  type="button"
                  className="primary-btn full-width"
                  onClick={() => {
                    setDirectCheckoutItems(null)
                    setCheckoutError('')
                    setShowAddAddressForm(addresses.length === 0)
                    loadProfile()
                    setPreviousPage('cart')
                    setActivePage('checkout')
                    window.location.hash = '/checkout'
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  Proceed to Checkout →
                </button>
              </aside>
            </div>
          )}
        </main>
      ) : activePage === 'checkout' ? (
        <CheckoutPage
          items={checkoutItems}
          totalAmount={checkoutTotal}
          isDirectBuy={Boolean(directCheckoutItems)}
          addresses={addresses}
          selectedAddressId={selectedAddressId}
          showAddAddressForm={showAddAddressForm}
          isBlocked={isBlocked}
          checkoutError={checkoutError}
          savingProfile={savingProfile}
          placingOrder={placingOrder}
          firstName={firstName}
          lastName={lastName}
          addressLine={addressLine}
          town={town}
          landmark={landmark}
          paymentMethod={paymentMethod}
          upiRef={upiRef}
          getDishImage={getDishImage}
          onBack={() => {
            if (directCheckoutItems) {
              setDirectCheckoutItems(null)
              setActivePage(previousPage && previousPage !== 'checkout' ? previousPage : 'home')
            } else {
              setActivePage('cart')
            }
            window.location.hash = '#home-hero'
          }}
          onUpdateDirectQty={updateDirectQty}
          onToggleAddAddress={() => setShowAddAddressForm((v) => !v)}
          onSelectAddress={(id) => {
            setSelectedAddressId(id)
            setCheckoutError('')
          }}
          onSetFirstName={setFirstName}
          onSetLastName={setLastName}
          onSetAddressLine={setAddressLine}
          onSetTown={setTown}
          onSetLandmark={setLandmark}
          onSaveAddress={handleSaveAddress}
          onSetPaymentMethod={setPaymentMethod}
          onSetUpiRef={setUpiRef}
          onSubmitCheckout={handleCheckout}
        />
      ) : activePage === 'order-confirmed' ? (
        <OrderConfirmedPage
          order={confirmedOrder}
          payment={confirmedPayment}
          getDishImage={getDishImage}
          onTrackOrder={(orderId) => openOrdersPage(orderId)}
          onContinueMenu={backToCategories}
        />
      ) : activePage === 'profile' ? (
        <main className="home-main profile-page-main">
          <div className="profile-page-header">
            <button
              type="button"
              className="outline-btn small-btn"
              onClick={() => setActivePage('home')}
            >
              ← Back to Home
            </button>
            <div className="profile-identity">
              <div className="profile-avatar-lg" aria-hidden="true">
                {customerName ? customerName.trim().charAt(0).toUpperCase() : 'Q'}
              </div>
              <div>
                <h1>{customerName || 'My Profile'}</h1>
                <p className="subtitle">
                  {user.phone_number} ·{' '}
                  <span className={isBlocked ? 'status-blocked' : 'status-active'}>
                    {isBlocked ? 'Blocked' : 'Active Account'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {isBlocked && (
            <div className="alert error blocked-banner" role="alert">
              Your account has been blocked by QISSA Admin. Ordering is currently disabled.
            </div>
          )}

          <div className="profile-subtabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={profileTab === 'profile'}
              className={`filter-btn ${profileTab === 'profile' ? 'active' : ''}`}
              onClick={() => {
                setProfileSavedMsg('')
                setProfileError('')
                setProfileTab('profile')
              }}
            >
              My Profile
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={profileTab === 'address'}
              className={`filter-btn ${profileTab === 'address' ? 'active' : ''}`}
              onClick={() => {
                setProfileSavedMsg('')
                setProfileError('')
                setProfileTab('address')
              }}
            >
              My Addresses
            </button>
          </div>

          <div className="profile-page-grid">
            {profileTab === 'profile' ? (
              <section className="profile-panel">
                <h2>Profile Details</h2>
                {profileError && (
                  <div className="alert error" role="alert">
                    {profileError}
                  </div>
                )}
                {profileSavedMsg && (
                  <div className="alert info" role="status">
                    {profileSavedMsg}
                  </div>
                )}

                <form onSubmit={handleSaveProfileName} className="checkout-form">
                  <label className="field-label" htmlFor="editable-name">
                    Name
                  </label>
                  <input
                    id="editable-name"
                    type="text"
                    placeholder="Enter your name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    disabled={savingProfile || isBlocked}
                    required
                  />

                  <label className="field-label" htmlFor="readonly-phone">
                    Phone Number
                  </label>
                  <input
                    id="readonly-phone"
                    type="tel"
                    value={user.phone_number}
                    readOnly
                    className="readonly-input"
                  />
                  <p className="helper-text">
                    Phone number is verified and cannot be edited.
                  </p>

                  <button
                    type="submit"
                    className="primary-btn full-width"
                    disabled={savingProfile || isBlocked}
                  >
                    {savingProfile ? 'Saving...' : 'Save'}
                  </button>
                </form>
              </section>
            ) : (
              <section className="profile-panel">
                <div className="panel-top-row">
                  <h2>My Addresses ({addresses.length})</h2>
                  <button
                    type="button"
                    className="outline-btn small-btn"
                    onClick={() => setShowAddAddressForm((v) => !v)}
                  >
                    {showAddAddressForm ? 'Cancel' : '+ Add New Address'}
                  </button>
                </div>

                {profileError && (
                  <div className="alert error" role="alert">
                    {profileError}
                  </div>
                )}
                {profileSavedMsg && (
                  <div className="alert info" role="status">
                    {profileSavedMsg}
                  </div>
                )}

                {addresses.length === 0 && !showAddAddressForm ? (
                  <div className="empty-address-box">
                    <p className="empty-text">No saved addresses yet.</p>
                    <button
                      type="button"
                      className="primary-btn small-btn"
                      onClick={() => setShowAddAddressForm(true)}
                    >
                      + Add Address
                    </button>
                  </div>
                ) : (
                  <div className="address-select-list">
                    {addresses.map((addr) => (
                      <div key={addr.id} className="saved-address-item">
                        <div>
                          <strong>
                            {addr.first_name} {addr.last_name}
                          </strong>
                          <p className="address-card-line">
                            {addr.address_line}, {addr.town}
                            {addr.landmark ? ` (Near ${addr.landmark})` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => handleDeleteAddress(addr.id)}
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {showAddAddressForm && (
                  <form onSubmit={handleSaveAddress} className="checkout-form add-address-inline">
                    <h3>Add New Address</h3>
                    <div className="form-row-2">
                      <div>
                        <label className="field-label" htmlFor="addr-first-name">
                          First Name
                        </label>
                        <input
                          id="addr-first-name"
                          type="text"
                          placeholder="First name"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          disabled={savingProfile || isBlocked}
                          required
                        />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="addr-last-name">
                          Last Name
                        </label>
                        <input
                          id="addr-last-name"
                          type="text"
                          placeholder="Last name"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          disabled={savingProfile || isBlocked}
                        />
                      </div>
                    </div>

                    <label className="field-label" htmlFor="addr-line">
                      Address
                    </label>
                    <input
                      id="addr-line"
                      type="text"
                      placeholder="House / Flat No., Street"
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                      disabled={savingProfile || isBlocked}
                      required
                    />

                    <label className="field-label" htmlFor="addr-town">
                      Town
                    </label>
                    <input
                      id="addr-town"
                      type="text"
                      placeholder="Town / City"
                      value={town}
                      onChange={(e) => setTown(e.target.value)}
                      disabled={savingProfile || isBlocked}
                      required
                    />

                    <label className="field-label" htmlFor="addr-landmark">
                      Landmark
                    </label>
                    <input
                      id="addr-landmark"
                      type="text"
                      placeholder="Nearby landmark"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      disabled={savingProfile || isBlocked}
                    />

                    <button
                      type="submit"
                      className="primary-btn full-width"
                      disabled={savingProfile || isBlocked}
                    >
                      {savingProfile ? 'Saving...' : 'Save'}
                    </button>
                  </form>
                )}
              </section>
            )}

            <section className="profile-panel">
              <div className="panel-top-row">
                <h2>Recent Orders ({orders.length})</h2>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => openOrdersPage()}
                >
                  Track All →
                </button>
              </div>
              {orders.length === 0 ? (
                <p className="empty-text">No orders placed yet.</p>
              ) : (
                <div className="orders-list">
                  {orders.slice(0, 3).map((order) => (
                    <article
                      key={order.id}
                      className="order-track-card clickable"
                      onClick={() => openOrdersPage(order.id)}
                    >
                      <div className="order-track-top">
                        <strong>{order.order_number}</strong>
                        <span className="order-status-tag">
                          {order.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="order-meta">
                        {order.items.map((i) => `${i.quantity}× ${i.dish_name}`).join(', ')}
                      </p>
                      <p className="order-meta">
                        <strong>₹{order.total_amount.toFixed(2)}</strong>
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
      ) : (
      <main className="home-main">
        {isBlocked && (
          <div className="alert error blocked-banner" role="alert">
            Your account has been blocked by QISSA Admin. Ordering is currently disabled.
          </div>
        )}
        {/* 2. Hero Banner */}
        <section id="home-hero" className="home-hero">
          <div className="home-hero-copy">
            <span className="pill-badge">THE TASTE OF ARABIA</span>
            <h1>Every Piece Tells a Story.</h1>
            <p>
              Welcome back, <strong>{user.phone_number}</strong>. Explore wood-smoked Mandhi,
              Madghout, charcoal Alfaham, Shawai, Broast, and chilled drinks.
            </p>
            <div className="home-hero-actions">
              <a href="#categories" className="primary-btn link-cta">
                Order Now →
              </a>
              <a href="#offers" className="outline-btn link-cta">
                Special Offers
              </a>
            </div>
          </div>

          <div className="home-hero-media">
            <img
              src={mandhiPlatterImg}
              alt="Signature Chicken Mandhi platter at QISSA"
            />
          </div>
        </section>

        {/* 3. Search Bar */}
        <section id="search" className="home-section search-section" aria-label="Search food items">
          <div className="search-box-wrap">
            <input
              type="search"
              className="search-input"
              placeholder="Search dishes or categories (e.g., Chicken Mandhi, Alfaham, Juice)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearchQuery('')}
              >
                Clear
              </button>
            )}
          </div>

          {searchQuery.trim() && (
            <div className="search-results">
              {searchResults.length === 0 ? (
                <p className="empty-text">No dishes found for &ldquo;{searchQuery}&rdquo;.</p>
              ) : (
                <div className="dish-grid-3">
                  {searchResults.map((dish) => {
                    const price = getDishPrice(dish.name)
                    const img = getDishImage(dish.name, dish.categoryName)
                    return (
                      <article
                        key={dish.id}
                        className="product-card"
                        onClick={() => openProductDetails(dish, dish.categoryName)}
                      >
                        <div className="product-card-img">
                          <img src={img} alt={dish.name} loading="lazy" />
                        </div>
                        <div className="product-card-body">
                          <span className="product-card-cat">{dish.categoryName}</span>
                          <h3 className="product-card-title">{dish.name}</h3>
                          <div className="product-card-footer">
                            <strong className="product-price">₹{price}</strong>
                            <div className="product-card-actions">
                              <button
                                type="button"
                                className="outline-btn small-btn"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  addToCart(dish)
                                }}
                              >
                                {addedProductToast === dish.name ? 'Added ✓' : '+ Cart'}
                              </button>
                              <button
                                type="button"
                                className="primary-btn small-btn"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleBuyNow(dish)
                                }}
                              >
                                Buy Now
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 4. Categories */}
        <section id="categories" className="home-section">
          <div className="section-header">
            <div>
              <h2>Categories</h2>
              <p className="section-hint">Select a box to browse dishes</p>
            </div>
          </div>

          {menuError && (
            <div className="alert error" role="alert">
              {menuError}
            </div>
          )}

          <div className="category-grid">
            {categories.map((category, index) => {
              const categoryImage = category.image_url || CATEGORY_IMAGES[category.name]
              return (
              <button
                key={category.id}
                type="button"
                className="category-box with-image"
                onClick={() => openCategoryPage(category)}
              >
                {categoryImage && (
                  <div className="category-thumb">
                    <img
                      src={categoryImage}
                      alt={category.name}
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="category-box-body">
                  <div className="category-box-top">
                    <span className="category-index">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="category-arrow" aria-hidden="true">
                      →
                    </span>
                  </div>
                  <span className="category-title">{category.name}</span>
                  <span className="category-count">
                    {category.dishes.length}{' '}
                    {category.dishes.length === 1 ? 'dish' : 'dishes'}
                  </span>
                </div>
              </button>
              )
            })}
          </div>
        </section>

        {/* 5. Best Sellers */}
        <section id="best-sellers" className="home-section">
          <div className="section-header">
            <div>
              <h2>Best Sellers</h2>
              <p className="section-hint">Most ordered dishes at QISSA</p>
            </div>
          </div>

          <div className="dish-grid-3">
            {BEST_SELLERS.map((item) => {
              const price = getDishPrice(item.name)
              return (
                <article
                  key={item.id}
                  className="product-card"
                  onClick={() => openProductDetails(item, item.category)}
                >
                  <div className="product-card-img">
                    <img src={item.image} alt={item.name} loading="lazy" />
                  </div>
                  <div className="product-card-body">
                    <span className="product-card-cat">{item.category}</span>
                    <h3 className="product-card-title">{item.name}</h3>
                    <div className="product-card-footer">
                      <strong className="product-price">₹{price}</strong>
                      <div className="product-card-actions">
                        <button
                          type="button"
                          className="outline-btn small-btn"
                          onClick={(e) => {
                            e.stopPropagation()
                            addToCart(item)
                          }}
                        >
                          {addedProductToast === item.name ? 'Added ✓' : '+ Cart'}
                        </button>
                        <button
                          type="button"
                          className="primary-btn small-btn"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleBuyNow(item)
                          }}
                        >
                          Buy Now
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        {/* 6. Special Offers */}
        <section id="offers" className="home-section">
          <div className="section-header">
            <div>
              <h2>Special Offers</h2>
              <p className="section-hint">Discounts and combo deals</p>
            </div>
          </div>

          <div className="offers-grid">
            {SPECIAL_OFFERS.map((offer) => (
              <article key={offer.code} className="offer-card">
                <span className="offer-code">{offer.code}</span>
                <h3>{offer.title}</h3>
                <p>{offer.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 7. Chef's Special */}
        <section id="chefs-special" className="home-section">
          <div className="section-header">
            <div>
              <h2>Chef&apos;s Special</h2>
              <p className="section-hint">Crafted exclusively in the QISSA kitchen</p>
            </div>
          </div>

          <div className="chef-layout">
            <div className="chef-image-wrap">
              <img
                src={alfahamMandhiImg}
                alt="Chef's Special Alfaham and Mutton Mandhi"
              />
            </div>
            <div className="chef-list">
              {CHEF_SPECIALS.map((item) => (
                <article
                  key={item.name}
                  className="chef-card clickable"
                  onClick={() => openProductDetails(item, 'Mandhi')}
                >
                  <div className="dish-box-header">
                    <span className="chef-tag">{item.tag}</span>
                    <strong className="product-price">₹{getDishPrice(item.name)}</strong>
                  </div>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  <div className="product-card-actions">
                    <button
                      type="button"
                      className="outline-btn small-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        addToCart(item)
                      }}
                    >
                      {addedProductToast === item.name ? 'Added ✓' : '+ Cart'}
                    </button>
                    <button
                      type="button"
                      className="primary-btn small-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleBuyNow(item)
                      }}
                    >
                      Buy Now
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 8. About QISSA */}
        <section id="about" className="home-section about-section">
          <div className="about-card">
            <span className="pill-badge">ABOUT QISSA</span>
            <h2>Rooted in Arabian Tradition, Served Fresh Every Day.</h2>
            <p>
              At QISSA, every platter begins with hand-picked spices, aged saffron basmati rice,
              and slow-roasted cuts prepared over glowing charcoal. From classic Mandhi and
              Madghout to crisp Broast and refreshing juices, we bring authentic flavors straight
              from our kitchen to your table.
            </p>
          </div>
        </section>

        {/* 9. Customer Reviews */}
        <section id="reviews" className="home-section">
          <div className="section-header">
            <div>
              <h2>Customer Reviews</h2>
              <p className="section-hint">Rated 4.9 ★ by our guests</p>
            </div>
          </div>

          <div className="reviews-grid">
            {REVIEWS.map((review) => (
              <article key={review.name} className="review-card">
                <div className="review-top">
                  <strong>{review.name}</strong>
                  <span className="review-rating">★ {review.rating}</span>
                </div>
                <p>&ldquo;{review.comment}&rdquo;</p>
              </article>
            ))}
          </div>
        </section>

        {/* 10. Location & Contact */}
        <section id="contact" className="home-section">
          <div className="section-header">
            <div>
              <h2>Location &amp; Contact</h2>
              <p className="section-hint">Visit us or call for table reservations</p>
            </div>
          </div>

          <div className="contact-grid">
            <div className="contact-info-card">
              <h3>QISSA Restaurant</h3>
              <p>MG Road, Kochi, Kerala 682016, India</p>
              <p>
                <strong>Phone:</strong> +91 98765 43210
              </p>
              <p>
                <strong>Email:</strong> hello@qissarestaurant.in
              </p>
              <p>
                <strong>Hours:</strong> Daily, 12:00 PM – 11:30 PM
              </p>
              <a
                href="https://maps.google.com/?q=MG+Road+Kochi+Kerala"
                target="_blank"
                rel="noreferrer"
                className="primary-btn link-cta"
              >
                Open in Google Maps →
              </a>
            </div>

            <div className="map-embed-card">
              <iframe
                title="QISSA Restaurant Location"
                src="https://www.openstreetmap.org/export/embed.html?bbox=76.275%2C9.965%2C76.295%2C9.985&layer=mapnik"
                loading="lazy"
              />
            </div>
          </div>
        </section>
      </main>
      )}

      {/* 11. Footer */}
      {activePage === 'home' ? (
        <footer className="home-footer">
          <div className="footer-inner">
            <div className="footer-col">
              <span className="footer-brand">QISSA</span>
              <p>With us, QISSA — Every Piece Tells a Story.</p>
            </div>
            <div className="footer-col">
              <strong>Quick Links</strong>
              <a href="#home-hero" onClick={() => setActivePage('home')}>Home</a>
              <a href="#categories" onClick={() => setActivePage('home')}>Menu</a>
              <a href="#about" onClick={() => setActivePage('home')}>About</a>
              <a href="#contact" onClick={() => setActivePage('home')}>Contact</a>
            </div>
            <div className="footer-col">
              <strong>Timings</strong>
              <span>Mon – Sun: 12:00 PM – 11:30 PM</span>
              <span>Takeaway &amp; Delivery Available</span>
            </div>
            <div className="footer-col">
              <strong>Social</strong>
              <a href="#contact" onClick={() => setActivePage('home')}>Instagram</a>
              <a href="#contact" onClick={() => setActivePage('home')}>WhatsApp</a>
              <a href="#contact" onClick={() => setActivePage('home')}>YouTube</a>
            </div>
          </div>
          <div className="footer-bottom">
            <span>With us, QISSA</span>
          </div>
        </footer>
      ) : (
        <footer className="home-footer compact-footer">
          <div className="compact-footer-inner">
            <span className="footer-brand">QISSA</span>
            <span className="compact-footer-copy">With us, QISSA — Daily 12:00 PM – 11:30 PM</span>
            <a href="#categories" onClick={backToCategories}>All Categories</a>
          </div>
        </footer>
      )}

    </div>
  )
}
