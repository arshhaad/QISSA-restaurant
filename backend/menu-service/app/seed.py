"""Initial menu data seeding."""

from sqlalchemy.orm import Session

from app.models import Category, Dish

INITIAL_MENU: list[tuple[str, list[tuple[str, bool]]]] = [
    (
        "Mandhi",
        [
            ("Chicken Mandhi", False),
            ("Alfaham Mandhi", False),
            ("Beef Mandhi", False),
            ("Mutton Mandhi", False),
            ("Fish Mandhi", False),
            ("Chicken 65 Mandhi", False),
            ("Peri Peri Mandhi", False),
            ("Half Chicken Mandhi", False),
            ("Full Chicken Mandhi", False),
        ],
    ),
    (
        "Madghout",
        [
            ("Chicken Madghout", False),
            ("Mutton Madghout", False),
            ("Beef Madghout", False),
            ("Hashi Madghout", False),
        ],
    ),
    (
        "Alfaham",
        [
            ("Classic Charcoal Alfaham", False),
            ("Peri Peri Alfaham", False),
            ("Pepper Alfaham", False),
            ("Kanthari Alfaham", False),
            ("Honey Chilli Alfaham", False),
        ],
    ),
    (
        "Shawai",
        [
            ("Full Shawai Chicken", False),
            ("Half Shawai Chicken", False),
            ("Spicy Masala Shawai", False),
            ("Garlic Butter Shawai", False),
        ],
    ),
    (
        "Broast",
        [
            ("4 Pc Crispy Broast", False),
            ("8 Pc Family Broast", False),
            ("Spicy Broast Strips", False),
            ("Broast Combo Box", False),
        ],
    ),
    (
        "Juice",
        [
            ("Fresh Lime Mint Cooler", True),
            ("Watermelon Fresh Juice", True),
            ("Mango Passion Shake", True),
            ("Avocado Dates Smoothie", True),
            ("Pomegranate Fresh Juice", True),
        ],
    ),
    (
        "Energy Drinks",
        [
            ("Classic Energy Boost", True),
            ("Blueberry Ice Fizz", True),
            ("Citrus Mint Charge", True),
            ("Zero Sugar Berry Fuel", True),
        ],
    ),
]


CATEGORY_DEFAULTS: dict[str, tuple[str, str]] = {
    "Mandhi": (
        "/menu-images/mandhi-platter.jpg",
        "Slow-cooked aged saffron basmati rice layered with tender spiced meats, roasted nuts, and signature tomato salata.",
    ),
    "Madghout": (
        "/menu-images/madghout.jpg",
        "Traditional Arabian pressure-cooked spiced rice infused with caramelized onions and aromatic whole spices.",
    ),
    "Alfaham": (
        "/menu-images/alfaham-mandhi.jpg",
        "Charcoal-grilled chicken marinated in hand-ground Arabian spices, served hot with garlic sauce and warm kuboos.",
    ),
    "Shawai": (
        "/menu-images/shawai.jpg",
        "Rotisserie-roasted whole and half chicken basted with garlic-herb butter, served with pickles and creamy dip.",
    ),
    "Broast": (
        "/menu-images/broast.jpg",
        "Golden crispy fried chicken platters served with seasoned fries and house garlic sauce.",
    ),
    "Juice": (
        "/menu-images/juice.jpg",
        "Freshly pressed juices, creamy shakes, and chilled coolers crafted to order.",
    ),
    "Energy Drinks": (
        "/menu-images/energy-drinks.jpg",
        "Ice-cold sparkling citrus and berry energy refreshers.",
    ),
}


def _default_dish_image(dish_name: str, category_name: str) -> str:
    lower = dish_name.lower()
    if "alfaham" in lower:
        return "/menu-images/alfaham-mandhi.jpg"
    if "madghout" in lower:
        return "/menu-images/madghout.jpg"
    if "shawai" in lower:
        return "/menu-images/shawai.jpg"
    if "broast" in lower:
        return "/menu-images/broast.jpg"
    if "energy" in lower:
        return "/menu-images/energy-drinks.jpg"
    if any(k in lower for k in ("juice", "cooler", "shake", "smoothie")):
        return "/menu-images/juice.jpg"
    if "mandhi" in lower:
        return "/menu-images/mandhi-platter.jpg"
    return CATEGORY_DEFAULTS.get(category_name, ("/menu-images/mandhi-platter.jpg", ""))[0]


def _default_dish_description(dish_name: str, category_name: str) -> str:
    cat = category_name.lower()
    if "mandhi" in cat:
        return f"{dish_name} slow-cooked with saffron basmati rice, whole spices, and garlic salata."
    if "madghout" in cat:
        return f"{dish_name} pressure-cooked in rich spiced broth with fragrant basmati rice."
    if "alfaham" in cat:
        return f"{dish_name} charcoal-grilled over glowing embers with Arabian spice marinade."
    if "shawai" in cat:
        return f"{dish_name} rotisserie-roasted with garlic-herb basting and creamy garlic dip."
    if "broast" in cat:
        return f"{dish_name} golden-fried crispy chicken served with fries and garlic sauce."
    if "juice" in cat or "energy" in cat:
        return f"{dish_name} served chilled over ice as a refreshing pairing with QISSA platters."
    return f"{dish_name} freshly prepared in the QISSA kitchen."


def seed_menu(db: Session) -> None:
    """Populate initial categories and dishes, backfilling missing default images and descriptions."""
    existing_cats = {cat.name.lower(): cat for cat in db.query(Category).all()}
    changed = False

    for category_name, items in INITIAL_MENU:
        default_img, default_desc = CATEGORY_DEFAULTS.get(category_name, ("", ""))
        cat = existing_cats.get(category_name.lower())
        if cat is None:
            cat = Category(name=category_name, image_url=default_img, description=default_desc)
            db.add(cat)
            db.flush()
            for dish_name, is_veg in items:
                db.add(
                    Dish(
                        name=dish_name,
                        is_veg=is_veg,
                        image_url=_default_dish_image(dish_name, category_name),
                        description=_default_dish_description(dish_name, category_name),
                        category_id=cat.id,
                    )
                )
            changed = True
            continue

        if not cat.image_url and default_img:
            cat.image_url = default_img
            changed = True
        if not cat.description and default_desc:
            cat.description = default_desc
            changed = True
        for dish in cat.dishes:
            if not dish.image_url:
                dish.image_url = _default_dish_image(dish.name, cat.name)
                changed = True
            if not dish.description:
                dish.description = _default_dish_description(dish.name, cat.name)
                changed = True

    if changed:
        db.commit()
