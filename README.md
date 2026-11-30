# QISSA Restaurant — Microservices Architecture

A full-stack microservices system for **QISSA Restaurant**, built with **Python (FastAPI + SQLAlchemy + Pydantic)** for core customer microservices, **Django REST Framework** as the Admin Backend-for-Frontend (BFF), **React + Vite** for the Customer and Admin web portals, and **Docker Compose** for containerized orchestration.

## Tech Stack

| Layer | Choice in QISSA |
| :--- | :--- |
| **Core Microservices** | FastAPI + Uvicorn (Python) |
| **API Gateway** | FastAPI async reverse proxy (`httpx`), `PyJWT` edge verification, `tenacity` retries |
| **Data & Validation** | SQLAlchemy 2.x + Pydantic v2 / `pydantic-settings` |
| **Storage (Database-per-Service)** | Isolated SQLite database per service (portable to PostgreSQL via `DATABASE_URL`) |
| **Admin Portal Backend** | Django + Django REST Framework (`QISSA-admin/backend`) acting as an HTTP BFF |
| **Frontend Portals** | React + Vite (`frontend/` for customers, `QISSA-admin/frontend/` for admins) |
| **Containerization & Reverse Proxy** | Docker, Docker Compose (`docker-compose.yml`), Nginx (`infrastructure/nginx/`) |
| **Testing & Resilience** | `pytest` (isolated in-memory SQLite + `MockTransport`), `tenacity` exponential backoff |

---

## Architecture Breakdown (Tasks 6a–6e)

### a. Break a Monolithic System into Services

Instead of a single monolithic restaurant application sharing one database and deployment unit, QISSA is decomposed by business capability into independent services:

| Service | Path | Port | Role |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `backend/api-gateway` | `8000` | Single entry point, routing, health aggregation, edge JWT validation |
| **Auth Service** | `backend/auth-service` | `8001` | Indian `+91` mobile OTP authentication & JWT token issuance |
| **User Service** | `backend/user-service` | `8002` | Customer profiles, multiple saved delivery addresses, admin block/unblock |
| **Menu Service** | `backend/menu-service` | `8003` | Categories, dishes (with veg/non-veg metadata), and customer dish reviews |
| **Order Service** | `backend/order-service` | `8004` | Order placement, `QIS-1xxx` numbering, order lifecycle status tracking |
| **Admin Backend (BFF)** | `QISSA-admin/backend` | `8005` | Restaurant staff API aggregating live data from Menu, Order, and User services |
| **Payment Service** | `backend/payment-service` | `8006` | COD (`PENDING`) and merchant UPI (`9946150870@upi`, `PAID`) payment records |
| **Notification Service** | `backend/notification-service` | `8007` | Persistent customer order-status notifications and read-state management |
| **Customer Frontend** | `frontend` | `5173` | React storefront for browsing menu, cart, checkout, tracking, reviews |
| **Admin Frontend** | `QISSA-admin/frontend` | `5174` | React dashboard for managing orders, categories, dishes, customers, sales reports |

#### Clean Modular Layout per Microservice
```text
backend/<service-name>/
├── app/
│   ├── __init__.py
│   ├── main.py        # FastAPI app, CORS, lifespan DB init, GET /health
│   ├── config.py      # Environment settings via pydantic-settings
│   ├── database.py    # Service-private SQLAlchemy engine & get_db session
│   ├── models.py      # Service-owned SQLAlchemy ORM tables
│   ├── schemas.py     # Contract-first Pydantic request/response schemas
│   ├── routes.py      # Thin HTTP transport layer (FastAPI routers)
│   └── service.py     # Business logic, validation rules, and HTTP integrations
├── tests/             # Isolated pytest suite per service
├── Dockerfile
└── requirements.txt
```

---

### b. Define Responsibilities and Ownership

Each domain service owns its own schema, business rules, and storage volume—no microservice reads or writes another service's database directly.

| Service | Core Responsibility | Owned Models / Tables | Primary API Endpoints |
| :--- | :--- | :--- | :--- |
| `api-gateway` | Reverse-proxy routing, `/health` aggregation, optional/strict JWT edge check | *Stateless* (no DB) | `GET /health`, `/{prefix}/{path}` (`/auth`, `/users`, `/menu`, `/orders`, `/payments`, `/notifications`) |
| `auth-service` | `+91` mobile OTP generation/expiry/rate-limiting & JWT (`HS256`) | `AuthUser`, `OtpRecord` | `POST /auth/request-otp`, `POST /auth/verify-otp`, `GET /auth/me` |
| `user-service` | Customer profiles, saved delivery addresses, active/blocked status | `UserProfile`, `UserAddress` | `GET /users`, `GET /users/by-phone/{phone}`, `PUT /users/profile`, `PATCH /users/{id}`, `GET/POST/DELETE /users/addresses` |
| `menu-service` | Dish categories, menu catalog, seeded dishes, dish ratings & reviews | `Category`, `Dish`, `DishReview` | `GET/POST/DELETE /menu/categories`, `GET/POST/PATCH/DELETE /menu/dishes`, `GET/POST /menu/dishes/{id}/reviews` |
| `order-service` | Order creation (`QIS-xxxx`), line items, lifecycle status transitions | `Order`, `OrderItem` | `POST /orders`, `GET /orders`, `GET /orders/{id}`, `PATCH /orders/{id}/status` |
| `payment-service` | COD & UPI recording, idempotent charging per `order_id`, merchant VPA info | `Payment` | `GET /payments/upi-info`, `POST /payments/charge`, `GET /payments/order/{order_id}` |
| `notification-service` | Customer order alerts, unread counters, mark read / mark all read | `Notification` | `POST /notifications`, `GET /notifications`, `PATCH /notifications/{id}/read`, `POST /notifications/mark-all-read` |
| `QISSA-admin/backend` | Admin dashboard aggregation, sales report computation, live sync proxy | Admin portal state | Proxies to `menu-service`, `order-service`, and `user-service` |

---

### c. Design Service Interactions

QISSA combines **edge gateway routing**, **direct service-to-service HTTP notifications with retries**, and an **Admin BFF aggregation layer**:

```mermaid
flowchart LR
    CustomerUI["Customer React App (:5173)"] --> GW["API Gateway (:8000)"]
    AdminUI["Admin React App (:5174)"] --> AdminBFF["QISSA-admin Django BFF (:8005)"]

    GW --> Auth["auth-service (:8001)"]
    GW --> User["user-service (:8002)"]
    GW --> Menu["menu-service (:8003)"]
    GW --> Order["order-service (:8004)"]
    GW --> Payment["payment-service (:8006)"]
    GW --> Notif["notification-service (:8007)"]

    Order -- "REST POST + tenacity retry" --> Notif

    AdminBFF -- "HTTP sync (httpx)" --> Menu
    AdminBFF -- "HTTP sync (httpx)" --> Order
    AdminBFF -- "HTTP sync (httpx)" --> User
```

#### Example Flow: Checkout, Order Placement, Payment & Admin Status Update
```mermaid
sequenceDiagram
    actor C as Customer UI
    participant GW as API Gateway
    participant U as user-service
    participant O as order-service
    participant P as payment-service
    participant N as notification-service
    participant A as Admin BFF (:8005)

    C->>GW: PUT /users/profile or POST /users/addresses
    GW->>U: Forward (+ verified X-Authenticated-* headers if Bearer token sent)
    U-->>GW: 200 / 201 Profile & active status check
    GW-->>C: Active customer & delivery address

    C->>GW: POST /orders
    GW->>O: Create order (PENDING)
    O->>N: POST /notifications (Order Placed, up to 3 attempts via tenacity)
    O-->>GW: 201 Order (QIS-1001)
    GW-->>C: Order created

    C->>GW: POST /payments/charge (COD or UPI)
    GW->>P: Idempotent payment charge (by order_id)
    P-->>GW: 201 Payment (PENDING or PAID)
    GW-->>C: Payment recorded

    Note over A,O: Staff updates kitchen / delivery status
    A->>O: PATCH /orders/{id}/status (PREPARING -> ON_THE_WAY -> DELIVERED)
    O->>N: POST /notifications (Status updated, tenacity retry)
    O-->>A: Updated order
```

---

### d. Justify Architectural Decisions

| Decision | Chosen Pattern | Justification & Trade-offs |
| :--- | :--- | :--- |
| **Decouple `auth-service` from `user-service`** | Dedicated OTP/JWT service (`8001`) + Profile/Address service (`8002`) | Separates security-critical credentials (`OtpRecord`, JWT signing keys) from frequently updated delivery details (`UserProfile`, `UserAddress`) and admin block flags. |
| **Database-per-Service** | Isolated SQLite DB file & named Docker volume per microservice | Enforces loose coupling and independent schema evolution; prevents cross-service table joins. Easy to swap per service to PostgreSQL via `DATABASE_URL` in production. |
| **API Gateway (`api-gateway`)** | Single FastAPI async proxy (`8000`) | Simplifies CORS, centralizes `/health` aggregation across 6 upstreams, retries transient `GET` transport drops, and verifies Bearer JWTs at the edge (injecting `X-Authenticated-User-Id` & `X-Authenticated-Phone`). |
| **Django BFF for Admin (`QISSA-admin`)** | Django + DRF (`8005`) calling FastAPI services over HTTP | Keeps a single source of truth—menu edits, order status updates, and customer blocks in Admin immediately reflect in Customer microservices without dual-database drift. |
| **Sync REST + `tenacity` vs. Message Broker** | Best-effort HTTP `POST` (`2s` timeout, 3 exponential-backoff attempts) | Eliminates RabbitMQ/Redis operational overhead for a single-restaurant deployment while tolerating transient `notification-service` blips without failing checkout. Can later be replaced by RabbitMQ/Redis Pub/Sub via `order-service/app/service.py` alone. |
| **Idempotent Payment Recording** | Unique `order_id` guard in `payment-service/app/service.py` | Prevents double-charging if the client or gateway retries `POST /payments/charge` for the same order. |

---

### e. Improve System Modularity

The following modularity, contract, and resilience practices are implemented across the codebase:

1. **Layered Service Architecture (`routes.py` → `service.py` → `models.py`)**: All 6 domain services and the API gateway separate HTTP routing (`routes.py` / `main.py`) from business rules and orchestration (`service.py`), Pydantic contracts (`schemas.py`), and ORM persistence (`models.py`).
2. **Contract-First APIs**: Every endpoint validates inputs and serializes outputs through explicit Pydantic v2 schemas (`schemas.py`) and `pydantic-settings` configs (`config.py`).
3. **Resilience & Bounded Retries**:
   - `order-service` uses `tenacity` (`stop_after_attempt(3)` + exponential backoff) with a `2.0s` timeout when notifying `notification-service`.
   - `api-gateway` uses `tenacity.AsyncRetrying` on idempotent `GET`/`HEAD`/`OPTIONS` calls for transient `ConnectError` / `ReadTimeout` failures.
4. **Edge Security & Identity Forwarding**: `api-gateway` verifies `Authorization: Bearer <jwt>` tokens with `PyJWT` (and supports strict enforcement via `GATEWAY_ENFORCE_JWT_AUTH=true`), forwarding verified `X-Authenticated-User-Id` and `X-Authenticated-Phone` headers upstream.
5. **Idempotency & Health Checks**: `payment-service` guarantees idempotent charges per `order_id`, and all 7 backend services expose `GET /health` (aggregated by `GET http://127.0.0.1:8000/health`).

---

## Running Locally & Testing

### Option 1: Docker Compose (All Services + Frontends)
```bash
docker compose up --build
```

### Option 2: Local Windows Development (`start-all.ps1`)
From the repository root:
```powershell
.\start-all.ps1
```
Launches:
- **Customer App:** `http://localhost:5173`
- **Admin Portal:** `http://localhost:5174`
- **API Gateway:** `http://127.0.0.1:8000/health`
- **Domain Services:** ports `8001`–`8007` (and Django Admin BFF on `8005`)

### Run All 7 Backend Microservice Test Suites
```powershell
foreach ($svc in @("api-gateway","auth-service","user-service","menu-service","order-service","payment-service","notification-service")) {
    Write-Host "=== Testing $svc ==="
    & ".\backend\$svc\.venv\Scripts\python.exe" -m pytest "backend\$svc\tests" -v
}
```
