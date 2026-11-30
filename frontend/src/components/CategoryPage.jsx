import { useMemo, useState } from 'react'

export default function CategoryPage({
  category,
  categories,
  allDishes,
  bestSellers,
  getDishPrice,
  getDishImage,
  getDishDescription,
  onBackHome,
  onSelectCategory,
  onOpenProduct,
  onOrderNow,
  onAddToCart,
}) {
  const [filterText, setFilterText] = useState('')
  const [addedDishId, setAddedDishId] = useState(null)

  const filteredDishes = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return category.dishes
    return category.dishes.filter((dish) => dish.name.toLowerCase().includes(q))
  }, [category.dishes, filterText])

  const dishStatsByName = useMemo(() => {
    const map = new Map()
    for (const d of allDishes) {
      map.set(d.name, {
        average_rating: d.average_rating ?? null,
        review_count: d.review_count ?? 0,
      })
    }
    return map
  }, [allDishes])

  const recommendations = useMemo(() => {
    const otherBestSellers = bestSellers.filter((item) => item.category !== category.name)
    const inCategoryPopular = category.dishes.slice(0, 2).map((d) => ({
      id: `rec-${d.id}`,
      dishId: d.id,
      name: d.name,
      category: category.name,
      is_veg: d.is_veg,
      image: getDishImage(d.name, category.name),
      badge: 'Top Pick',
    }))

    const combined = [
      ...otherBestSellers.map((item) => ({ ...item, badge: 'Best Seller' })),
      ...inCategoryPopular,
    ]
    const seen = new Set()
    const unique = []
    for (const item of combined) {
      if (seen.has(item.name)) continue
      seen.add(item.name)
      unique.push(item)
      if (unique.length === 3) break
    }
    return unique
  }, [bestSellers, category, getDishImage])

  function handleQuickAdd(event, dish) {
    event.stopPropagation()
    onAddToCart(dish, 1)
    setAddedDishId(dish.id)
    setTimeout(() => {
      setAddedDishId((curr) => (curr === dish.id ? null : curr))
    }, 1200)
  }

  return (
    <main className="home-main profile-page-main category-page-main">
      {/* Top Breadcrumb + Title */}
      <div className="category-page-header">
        <div className="page-breadcrumb-row">
          <button type="button" className="outline-btn small-btn" onClick={onBackHome}>
            ← All Categories
          </button>
          <div>
            <h1>{category.name}</h1>
            <p className="section-hint">
              {category.description
                ? category.description
                : `${category.dishes.length} ${
                    category.dishes.length === 1 ? 'dish' : 'dishes'
                  } available · Images, prices & customer reviews`}
            </p>
          </div>
        </div>

        <div className="category-filter-box">
          <input
            type="search"
            className="category-filter-input"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={`Search in ${category.name}...`}
            aria-label={`Search dishes in ${category.name}`}
          />
        </div>
      </div>

      {/* Category Gallery (when 2-3 images configured in Admin) */}
      {category.images && category.images.length > 1 && (
        <div className="category-gallery-strip" aria-label={`${category.name} gallery`}>
          {category.images.slice(0, 3).map((src, idx) => (
            <img
              key={`${idx}-${src.slice(0, 24)}`}
              src={src}
              alt={`${category.name} ${idx + 1}`}
              loading="lazy"
            />
          ))}
        </div>
      )}

      {/* Category Switcher Tabs */}
      <div className="category-switcher" role="tablist" aria-label="Switch category">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={cat.id === category.id}
            className={`category-tab-pill ${cat.id === category.id ? 'active' : ''}`}
            onClick={() => {
              setFilterText('')
              onSelectCategory(cat)
            }}
          >
            {cat.name}
            <span>{cat.dishes.length}</span>
          </button>
        ))}
      </div>

      {/* Category Dishes Grid (3 per row) */}
      <section className="category-listing-section">
        {filteredDishes.length === 0 ? (
          <div className="empty-box">
            No dishes in {category.name} match &ldquo;{filterText}&rdquo;.
          </div>
        ) : (
          <div className="dish-grid-3">
            {filteredDishes.map((dish) => {
              const price = getDishPrice(dish.name)
              const img = getDishImage(dish.name, category.name)
              const desc = getDishDescription(dish.name, category.name)
              const stats = dishStatsByName.get(dish.name) || {
                average_rating: dish.average_rating ?? null,
                review_count: dish.review_count ?? 0,
              }
              const ratingLabel =
                stats.review_count > 0 && stats.average_rating
                  ? `★ ${stats.average_rating} (${stats.review_count} ${
                      stats.review_count === 1 ? 'review' : 'reviews'
                    })`
                  : '★ New · View & add review →'

              return (
                <article
                  key={dish.id}
                  className="product-card"
                  onClick={() => onOpenProduct(dish, category.name)}
                >
                  <div className="product-card-img">
                    <img src={img} alt={dish.name} loading="lazy" />
                    <span className="product-rating-badge">
                      {stats.review_count > 0 && stats.average_rating
                        ? `★ ${stats.average_rating}`
                        : 'QISSA'}
                    </span>
                  </div>
                  <div className="product-card-body">
                    <span className="product-card-cat">{category.name}</span>
                    <h3 className="product-card-title">{dish.name}</h3>
                    <p className="product-card-desc">{desc}</p>
                    <div className="product-card-review-row">{ratingLabel}</div>
                    <div className="product-card-footer">
                      <strong className="product-price">₹{price}</strong>
                      <div className="product-card-actions">
                        <button
                          type="button"
                          className="outline-btn small-btn"
                          onClick={(e) => handleQuickAdd(e, dish)}
                        >
                          {addedDishId === dish.id ? 'Added ✓' : '+ Cart'}
                        </button>
                        <button
                          type="button"
                          className="primary-btn small-btn"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOrderNow(dish)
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
      </section>

      {/* Best Seller Recommendations */}
      <section className="home-section">
        <div className="section-header">
          <div>
            <h2>Best Sellers &amp; Recommended</h2>
            <p className="section-hint">
              Most ordered QISSA favorites &amp; pairings with {category.name}
            </p>
          </div>
        </div>
        <div className="dish-grid-3">
          {recommendations.map((item) => {
            const price = getDishPrice(item.name)
            const stats = dishStatsByName.get(item.name) || {
              average_rating: null,
              review_count: 0,
            }
            return (
              <article
                key={item.id}
                className="product-card"
                onClick={() => onOpenProduct(item, item.category)}
              >
                <div className="product-card-img">
                  <img src={item.image} alt={item.name} loading="lazy" />
                  <span className="product-rating-badge">{item.badge}</span>
                </div>
                <div className="product-card-body">
                  <span className="product-card-cat">{item.category}</span>
                  <h3 className="product-card-title">{item.name}</h3>
                  <div className="product-card-review-row">
                    {stats.review_count > 0 && stats.average_rating
                      ? `★ ${stats.average_rating} (${stats.review_count} ${
                          stats.review_count === 1 ? 'review' : 'reviews'
                        })`
                      : 'Customer favorite · View reviews →'}
                  </div>
                  <div className="product-card-footer">
                    <strong className="product-price">₹{price}</strong>
                    <div className="product-card-actions">
                      <button
                        type="button"
                        className="outline-btn small-btn"
                        onClick={(e) => handleQuickAdd(e, item)}
                      >
                        {addedDishId === item.id ? 'Added ✓' : '+ Cart'}
                      </button>
                      <button
                        type="button"
                        className="primary-btn small-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOrderNow(item)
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
  )
}
