"""Tests for menu categories, dishes, and veg/non-veg filtering."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.seed import seed_menu


@pytest.fixture()
def client():
    """Provide a FastAPI TestClient backed by an isolated, seeded in-memory DB."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as db:
        seed_menu(db)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_seeded_categories_and_mandhi_dishes(client: TestClient):
    res = client.get("/menu/categories")
    assert res.status_code == 200
    categories = res.json()
    assert [c["name"] for c in categories] == [
        "Mandhi",
        "Madghout",
        "Alfaham",
        "Shawai",
        "Broast",
        "Juice",
        "Energy Drinks",
    ]
    mandhi = categories[0]
    assert [d["name"] for d in mandhi["dishes"]] == [
        "Chicken Mandhi",
        "Alfaham Mandhi",
        "Beef Mandhi",
        "Mutton Mandhi",
        "Fish Mandhi",
        "Chicken 65 Mandhi",
        "Peri Peri Mandhi",
        "Half Chicken Mandhi",
        "Full Chicken Mandhi",
    ]
    assert all(d["is_veg"] is False for d in mandhi["dishes"])
    # Juice & Energy Drinks are veg
    assert all(d["is_veg"] is True for d in categories[5]["dishes"])
    assert all(d["is_veg"] is True for d in categories[6]["dishes"])


def test_create_category_dish_and_filter_veg(client: TestClient):
    cat_res = client.post("/menu/categories", json={"name": "Starters"})
    assert cat_res.status_code == 201
    cat_id = cat_res.json()["id"]

    # Duplicate category rejected
    dup_res = client.post("/menu/categories", json={"name": "starters"})
    assert dup_res.status_code == 409

    # Add veg dish
    veg_res = client.post(
        "/menu/dishes",
        json={"name": "Paneer Tikka", "is_veg": True, "category_id": cat_id},
    )
    assert veg_res.status_code == 201
    assert veg_res.json()["is_veg"] is True

    # Filter veg only
    filtered = client.get("/menu/dishes", params={"veg": "true"})
    assert filtered.status_code == 200
    veg_names = [d["name"] for d in filtered.json()]
    assert "Paneer Tikka" in veg_names


def test_create_dish_invalid_category_returns_404(client: TestClient):
    res = client.post(
        "/menu/dishes",
        json={"name": "Ghost Dish", "is_veg": False, "category_id": 9999},
    )
    assert res.status_code == 404


def test_create_and_list_dish_reviews(client: TestClient):
    dishes = client.get("/menu/dishes").json()
    dish_id = dishes[0]["id"]

    post_res = client.post(
        f"/menu/dishes/{dish_id}/reviews",
        json={
            "customer_phone": "+919876543210",
            "customer_name": "Ameen K.",
            "rating": 5,
            "comment": "Juicy chicken and fragrant saffron rice!",
        },
    )
    assert post_res.status_code == 201
    assert post_res.json()["rating"] == 5

    list_res = client.get(f"/menu/dishes/{dish_id}/reviews")
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["customer_name"] == "Ameen K."

    cat_res = client.get("/menu/categories")
    assert cat_res.status_code == 200
    first_dish = cat_res.json()[0]["dishes"][0]
    assert first_dish["review_count"] == 1
    assert first_dish["average_rating"] == 5.0


def test_category_and_dish_image_url_persistence(client: TestClient):
    cat_res = client.post(
        "/menu/categories",
        json={
            "name": "Desserts",
            "description": "Sweet Arabian desserts.",
            "image_url": "https://example.com/desserts.jpg",
        },
    )
    assert cat_res.status_code == 201
    cat_id = cat_res.json()["id"]
    assert cat_res.json()["image_url"] == "https://example.com/desserts.jpg"
    assert cat_res.json()["description"] == "Sweet Arabian desserts."

    patch_cat = client.patch(
        f"/menu/categories/{cat_id}",
        json={"description": "Warm Kunafa & Baklava", "image_url": "https://example.com/desserts-v2.jpg"},
    )
    assert patch_cat.status_code == 200
    assert patch_cat.json()["image_url"] == "https://example.com/desserts-v2.jpg"
    assert patch_cat.json()["description"] == "Warm Kunafa & Baklava"

    dish_res = client.post(
        "/menu/dishes",
        json={
            "name": "Kunafa",
            "description": "Crispy pastry with sweet cheese.",
            "is_veg": True,
            "image_url": "https://example.com/kunafa.jpg",
            "category_id": cat_id,
        },
    )
    assert dish_res.status_code == 201
    assert dish_res.json()["image_url"] == "https://example.com/kunafa.jpg"
    assert dish_res.json()["description"] == "Crispy pastry with sweet cheese."

    dish_id = dish_res.json()["id"]
    patch_dish = client.patch(
        f"/menu/dishes/{dish_id}",
        json={"description": "Warm pistachio kunafa.", "image_url": "https://example.com/kunafa-v2.jpg"},
    )
    assert patch_dish.status_code == 200
    assert patch_dish.json()["image_url"] == "https://example.com/kunafa-v2.jpg"
    assert patch_dish.json()["description"] == "Warm pistachio kunafa."

    # Up to 3 images supported, >3 rejected with 422
    multi_patch = client.patch(
        f"/menu/dishes/{dish_id}",
        json={"images": ["https://a/1.jpg", "https://a/2.jpg", "https://a/3.jpg"]},
    )
    assert multi_patch.status_code == 200
    assert multi_patch.json()["images"] == ["https://a/1.jpg", "https://a/2.jpg", "https://a/3.jpg"]
    assert multi_patch.json()["image_url"] == "https://a/1.jpg"

    too_many = client.patch(
        f"/menu/dishes/{dish_id}",
        json={"images": ["1", "2", "3", "4"]},
    )
    assert too_many.status_code == 422


def test_redis_menu_caching_invalidation_and_metrics(client: TestClient, monkeypatch):
    from fnmatch import fnmatch
    from app import cache

    store: dict[str, str] = {}

    class FakeRedis:
        def get(self, key: str):
            return store.get(key)

        def set(self, key: str, value: str, ex: int | None = None):
            store[key] = value

        def scan_iter(self, match: str = "*"):
            return [k for k in store if fnmatch(k, match)]

        def delete(self, *keys: str):
            for k in keys:
                store.pop(k, None)

    monkeypatch.setattr(cache, "get_redis_client", lambda: FakeRedis())
    monkeypatch.setitem(cache._stats, "hits", 0)
    monkeypatch.setitem(cache._stats, "misses", 0)

    # First read populates cache (miss), second read hits cache
    r1 = client.get("/menu/categories")
    assert r1.status_code == 200
    assert "X-Process-Time-Ms" in r1.headers
    assert "menu:categories:all" in store

    r2 = client.get("/menu/categories")
    assert r2.status_code == 200
    assert cache.get_cache_stats()["hits"] == 1
    assert cache.get_cache_stats()["misses"] == 1

    # Creating a category invalidates cached menu keys
    c_res = client.post("/menu/categories", json={"name": "Desserts"})
    assert c_res.status_code == 201
    assert "menu:categories:all" not in store

    metrics_res = client.get("/metrics")
    assert metrics_res.status_code == 200
    body = metrics_res.json()
    assert body["service"] == "menu-service"
    assert body["extra"]["menu_cache_hits"] == 1
    assert body["requests_total"] >= 3
