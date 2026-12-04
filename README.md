# QISSA Restaurant — Microservices Architecture

A full-stack microservices system for **QISSA Restaurant**, built with **Python (FastAPI + SQLAlchemy + Pydantic)** for core customer and delivery microservices, **Django REST Framework** as the Admin Backend-for-Frontend (BFF), **React + Vite** for the Customer, Delivery Agent, and Admin web portals, **RabbitMQ** for async event messaging, **Redis** for menu read caching, **Prometheus + Grafana** for performance monitoring, and **Docker Compose + Nginx** for containerized orchestration.

## Tech Stack

| Layer | Choice in QISSA |
| :--- | :--- |
| **Core Microservices** | FastAPI + Uvicorn (Python) across 7 domain services |
| **API Gateway** | FastAPI async reverse proxy (`httpx`), `PyJWT` edge verification, `tenacity` retries |
| **Async Messaging** | **RabbitMQ** (`aio-pika`, durable topic exchange `qissa.events` + HTTP fallback) |
| **Caching** | **Redis** (`redis:7-alpine`) caching `menu-service` reads with automatic write invalidation |
| **Observability** | Structured JSON logs (`X-Request-ID`, `X-Process-Time-Ms`), Prometheus (`/metrics`, `:9090`), Grafana (`:3000`) |
| **Data & Validation** | SQLAlchemy 2.x + Pydantic v2 / `pydantic-settings` |
| **Storage (Database-per-Service)** | Isolated SQLite database per service (portable to PostgreSQL via `DATABASE_URL`) |
| **Admin Portal Backend** | Django + Django REST Framework (`QISSA-admin/backend`) acting as an HTTP BFF |
| **Frontend Portals** | React + Vite (`frontend/` for Customer & `/agent` Portal, `QISSA-admin/frontend/` for Admin) |
| **Containerization & Reverse Proxy** | Docker, Docker Compose (`docker-compose.yml`), Nginx (`infrastructure/nginx/`) |
| **Testing & Resilience** | `pytest` (isolated in-memory SQLite + `MockTransport`), `tenacity` exponential backoff |

---

## Architecture Breakdown

### 1. Service Map (Monorepo + Database-per-Service)

Each domain service owns its own schema, business rules, and storage volume—no microservice reads or writes another service's database directly.

| Service | Path | Port | Owned Tables / Role | Primary API / URL |
| :--- | :--- | :--- | :--- | :--- |
| **API Gateway** | `backend/api-gateway` | `8000` | Stateless edge proxy, `/health` aggregation, JWT check, `/metrics` | `/auth`, `/users`, `/menu`, `/orders`, `/payments`, `/notifications`, `/delivery` |
| **Auth Service** | `backend/auth-service` | `8001` | `AuthUser`, `OtpRecord` — `+91` OTP auth & `HS256` JWT | `POST /auth/request-otp`, `POST /auth/verify-otp`, `GET /auth/me` |
| **User Service** | `backend/user-service` | `8002` | `UserProfile`, `UserAddress` — profiles, addresses, block toggle | `GET /users`, `PUT /users/profile`, `GET/POST/DELETE /users/addresses` |
| **Menu Service** | `backend/menu-service` | `8003` | `Category`, `Dish`, `DishReview` + **Redis cache** (`menu:*`) | `GET/POST/PATCH/DELETE /menu/categories`, `/menu/dishes`, `/menu/dishes/{id}/reviews` |
| **Order Service** | `backend/order-service` | `8004` | `Order`, `OrderItem` + **RabbitMQ publisher** (`qissa.events`) | `POST /orders`, `GET /orders`, `PATCH /orders/{id}/assign`, `PATCH /orders/{id}/status` |
| **Admin Backend (BFF)** | `QISSA-admin/backend` | `8005` | Django Admin + BFF (`menu_mgmt`, `orders_mgmt`, `delivery_mgmt`, `customers_reports`), `/health/` | `/QISSA/`, `/api/admin/*` |
| **Payment Service** | `backend/payment-service` | `8006` | `Payment` — idempotent `COD` & `UPI` charge recording | `GET /payments/upi-info`, `POST /payments/charge`, `GET /payments/order/{id}` |
| **Notification Service** | `backend/notification-service` | `8007` | `Notification` + **RabbitMQ consumer** (`notification.orders`) | `POST /notifications`, `GET /notifications`, `PATCH /notifications/{id}/read` |
| **Delivery Service** | `backend/delivery-service` | `8008` | `DeliveryAgent`, `AgentActivityLog`, `AgentWalletTransaction`, `AgentReview` + **RabbitMQ consumer** (`delivery.commissions`) | `/delivery/agents/*`, `/delivery/portal/*`, `/delivery/reviews/*` |
| **Customer & Agent UI** | `frontend` | `5173` | React storefront (`/`), Delivery Agent sidebar portal (`/agent`) | `http://localhost:5173`, `http://localhost:5173/agent` |
| **Admin UI** | `QISSA-admin/frontend` | `5174` | React Admin portal (KPIs, Orders, Menu, CRM, Delivery Fleet) | `http://localhost:5174/QISSA` |
| **RabbitMQ** | `docker-compose.yml` | `5672` / `15672` | Async topic exchange `qissa.events` (`order.*`, `order.delivered`) | Management UI: `http://localhost:15672` (`guest` / `guest`) |
| **Redis** | `docker-compose.yml` | `6379` | In-memory menu read cache (`120s` TTL) | `redis://localhost:6379/0` |
| **Prometheus + Grafana** | `infrastructure/` | `9090` / `3000` | Scrapes `/metrics` across gateway & services, renders live dashboards | Prometheus: `:9090`, Grafana: `http://localhost:3000` (`admin` / `admin`) |

#### Clean Modular Layout per Microservice
```text
backend/<service-name>/
├── app/
│   ├── __init__.py
│   ├── main.py           # FastAPI app, CORS, lifespan startup, GET /health
│   ├── config.py         # Environment settings via pydantic-settings
│   ├── database.py       # Service-private SQLAlchemy engine & get_db session
│   ├── models.py         # Service-owned SQLAlchemy ORM tables
│   ├── schemas.py        # Contract-first Pydantic v2 schemas
│   ├── routes.py         # Thin HTTP transport layer (FastAPI routers)
│   ├── service.py        # Business logic, validation rules & integrations
│   ├── events.py         # RabbitMQ publisher (order-service)
│   ├── consumer.py       # RabbitMQ async consumer (notification & delivery services)
│   ├── cache.py          # Redis cache helper & invalidation (menu-service)
│   └── observability.py  # JSON structured logs, X-Request-ID, X-Process-Time-Ms, /metrics
├── tests/                # Isolated pytest suite per service
├── Dockerfile
└── requirements.txt
```

---

### 2. Service Interactions & Event-Driven Flow

QISSA combines **Nginx/API Gateway routing**, **Redis read caching**, **async RabbitMQ events**, and **Django BFF admin orchestration**:

```mermaid
flowchart LR
    CustomerUI["Customer & /agent UI (:5173)"] --> GW["API Gateway (:8000)"]
    AdminUI["Admin UI (:5174)"] --> AdminBFF["QISSA-admin Django BFF (:8005)"]

    GW --> Auth["auth-service (:8001)"]
    GW --> User["user-service (:8002)"]
    GW --> Menu["menu-service (:8003)"]
    GW --> Order["order-service (:8004)"]
    GW --> Payment["payment-service (:8006)"]
    GW --> Notif["notification-service (:8007)"]
    GW --> Delivery["delivery-service (:8008)"]

    Menu <--> Redis["Redis Cache (:6379)"]
    Order -- "publish order.*" --> RMQ["RabbitMQ qissa.events (:5672)"]
    RMQ -- "notification.orders" --> Notif
    RMQ -- "delivery.commissions (order.delivered)" --> Delivery

    AdminBFF -- "HTTP sync (httpx)" --> Menu
    AdminBFF -- "HTTP sync (httpx)" --> Order
    AdminBFF -- "HTTP sync (httpx)" --> User
    AdminBFF -- "HTTP sync (httpx)" --> Delivery

    Prom["Prometheus (:9090)"] -- "scrape /metrics" --> GW
    Prom --> Menu
    Prom --> Order
    Prom --> Notif
    Prom --> Delivery
    Grafana["Grafana (:3000)"] --> Prom
```

#### Order, Dispatch, Commission & Review Flow
1. **Menu Browse (`menu-service` + `redis`)**: Customer reads hit Redis (`menu:categories:*`, `menu:dishes:*`); Admin menu edits invalidate `menu:*` immediately.
2. **Checkout (`order-service` + `payment-service`)**: Gateway validates JWT and creates the order (`PENDING`) and idempotent payment (`COD` or `UPI`). `order-service` publishes `order.created` to RabbitMQ (`qissa.events`).
3. **Kitchen & Agent Assignment (`QISSA-admin` -> `order-service`)**: Owner updates status (`PREPARING` -> `READY` -> `ON_THE_WAY`) and assigns an active delivery agent.
4. **Delivery & Wallet Credit (`/agent` -> `delivery-service` + RabbitMQ)**: When delivered, `order.delivered` triggers `notification.orders` and `delivery.commissions`, idempotently crediting the agent's `AgentWalletTransaction` (`COMMISSION`) ledger.
5. **Customer Review (`delivery-service`)**: Customer submits a 1–5 star rating once per delivered order.

---

### 3. Architectural Decisions & Observability

- **Decoupled `auth-service` (`8001`) vs `user-service` (`8002`) vs `delivery-service` (`8008`)**: Separates customer OTP/JWT auth, customer addresses/profiles, and admin-managed delivery fleet auth + wallet ledgers.
- **RabbitMQ with Graceful HTTP Fallback**: `order-service` publishes persistent messages to `qissa.events` via `aio-pika`, and automatically falls back to `tenacity`-retried HTTP if RabbitMQ isn't running during lightweight local dev.
- **Idempotent Commission & Payment Writes**: `payment-service` guards on `order_id`, and `delivery-service` checks for existing `COMMISSION` ledger rows per `order_id` so RabbitMQ redeliveries never double-credit an agent.
- **Operational Observability**:
  - Every request logs JSON (`service`, `request_id`, `method`, `path`, `status`, `duration_ms`) and returns `X-Request-ID` + `X-Process-Time-Ms` headers.
  - `/metrics` exposes Prometheus counters (`qissa_http_requests_total`, `qissa_http_errors_total`, `qissa_http_request_duration_ms_sum`, `qissa_menu_cache_hits_total`).
  - Pre-provisioned Grafana (`http://localhost:3000`) renders live traffic, latency, error rate, and Redis cache metrics automatically.

---

## Running Locally & Testing

### Option 1: Docker Compose (Full Stack + RabbitMQ + Redis + Prometheus + Grafana)
Make sure Docker Desktop is running, then from the repository root:
```bash
docker compose up --build
```
Access:
- **Customer App:** `http://localhost:5173`
- **Delivery Agent Portal:** `http://localhost:5173/agent`
- **Admin Portal:** `http://localhost:5174/QISSA` (`admin` / `qissa123`)
- **API Gateway Health:** `http://localhost:8000/health`
- **RabbitMQ Management UI:** `http://localhost:15672` (`guest` / `guest`)
- **Prometheus:** `http://localhost:9090`
- **Grafana Dashboard:** `http://localhost:3000` (`admin` / `admin`)

### Option 2: Local Windows Development (`start-all.ps1`)
From the repository root:
```powershell
.\start-all.ps1
```
Launches:
- **Customer App:** `http://localhost:5173`
- **Agent Portal:** `http://localhost:5173/agent`
- **Admin Portal:** `http://localhost:5174/QISSA` (`admin` / `qissa123`)
- **Django Admin:** `http://127.0.0.1:8005/QISSA/`
- **API Gateway Health:** `http://127.0.0.1:8000/health`
- **Domain Services:** ports `8001`–`8008`

### Run All Backend Microservice Test Suites
```powershell
foreach ($svc in @("api-gateway","auth-service","user-service","menu-service","order-service","payment-service","notification-service","delivery-service")) {
    Write-Host "=== Testing $svc ==="
    Push-Location "backend\$svc"
    .\.venv\Scripts\python.exe -m pytest -v
    Pop-Location
}
```
