# Pre-order Web Application - System Topology & Communication Flow

## System Architecture Overview

```mermaid
graph TB
    %% User Layer
    User[👤 Customer]

    %% Frontend Layer
    Frontend[🌐 Next.js Frontend<br/>Port: 3000<br/>Technology: React + Tailwind]

    %% API Gateway / Load Balancer (Future)
    subgraph "API Layer"
        LB[⚖️ Load Balancer<br/>Future Enhancement]
    end

    %% Microservices Layer
    subgraph "Microservices Architecture"
        Checkout[🛒 Checkout Service<br/>Port: 8001<br/>Python FastAPI<br/>Order Management]

        Inventory[📦 Inventory Service<br/>Port: 8080<br/>Java Spring Boot<br/>Product Catalog]

        Payment[💳 Payment Service<br/>Port: 3002<br/>Node.js Express<br/>Payment Processing]

        Email[📧 Email Service<br/>Port: 3003<br/>Node.js Express<br/>Notifications]
    end

    %% External Services
    subgraph "External Services"
        Stripe[🔒 Stripe API<br/>Payment Gateway]
        Gmail[📬 Gmail SMTP<br/>Email Delivery]
    end

    %% Data Storage (Future - Currently Mock)
    subgraph "Data Layer (Future)"
        MongoDB[(🗃️ MongoDB<br/>Document Database)]
        Redis[(⚡ Redis<br/>Cache & Sessions)]
    end

    %% User Interactions
    User --> Frontend

    %% Frontend to Services
    Frontend --> Inventory
    Frontend --> Checkout
    Frontend --> Payment
    Frontend --> Email

    %% Inter-service Communication
    Checkout --> Inventory
    Checkout --> Payment
    Payment --> Email
    Payment --> Checkout

    %% External Service Integration
    Payment --> Stripe
    Email --> Gmail

    %% Future Data Connections (Dashed)
    Checkout -.-> MongoDB
    Inventory -.-> MongoDB
    Checkout -.-> Redis
    Inventory -.-> Redis

    %% Styling
    classDef frontend fill:#e1f5fe,stroke:#01579b,stroke-width:2px
    classDef service fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
    classDef external fill:#fff3e0,stroke:#e65100,stroke-width:2px
    classDef storage fill:#e8f5e8,stroke:#1b5e20,stroke-width:2px
    classDef user fill:#fce4ec,stroke:#880e4f,stroke-width:2px

    class Frontend frontend
    class Checkout,Inventory,Payment,Email service
    class Stripe,Gmail external
    class MongoDB,Redis storage
    class User user
```

## Communication Flow Diagrams

### 1. Product Browse Flow
```mermaid
sequenceDiagram
    participant U as 👤 Customer
    participant F as 🌐 Frontend
    participant I as 📦 Inventory Service

    U->>F: Visit Homepage
    F->>I: GET /inventory/products
    I-->>F: Product List with Stock
    F-->>U: Display Product Grid

    U->>F: Click Product Image
    F-->>U: Show Image Modal

    U->>F: Select Quantity
    F-->>U: Update Cart State
```

### 2. Complete Checkout Flow
```mermaid
sequenceDiagram
    participant U as 👤 Customer
    participant F as 🌐 Frontend
    participant I as 📦 Inventory Service
    participant C as 🛒 Checkout Service
    participant P as 💳 Payment Service
    participant E as 📧 Email Service
    participant S as 🔒 Stripe API
    participant G as 📬 Gmail SMTP

    %% Product Selection
    U->>F: Select Products & Fulfillment
    F->>F: Store Cart in localStorage

    %% Authentication
    U->>F: Proceed to Checkout
    F->>F: Navigate to /auth
    U->>F: Sign In/Up (Mock)
    F->>F: Store user in localStorage

    %% Checkout Initiation
    F->>C: POST /checkout/initiate
    Note over C: Reserve Stock<br/>(Mock in-memory)
    C->>I: Validate Stock Levels
    I-->>C: Stock Confirmation
    C-->>F: Reservation ID + Timeout

    %% Payment Processing
    F->>P: POST /payment/create-intent
    P->>S: Create Payment Intent
    S-->>P: Payment Intent + Client Secret
    P-->>F: Payment Intent Details

    U->>F: Enter Payment Details
    F->>P: POST /payment/confirm
    P->>S: Confirm Payment
    S-->>P: Payment Success
    P-->>F: Payment Confirmed

    %% Order Completion
    F->>C: POST /checkout/complete
    Note over C: Finalize Order<br/>Update Stock
    C->>I: Confirm Stock Allocation
    I-->>C: Stock Updated
    C-->>F: Order Confirmation

    %% Email Notification
    P->>E: POST /email/send-confirmation
    E->>G: Send Email via SMTP
    G-->>E: Email Sent
    E-->>P: Confirmation

    F-->>U: Order Success + Order ID

    %% Order History
    U->>F: Visit /orders
    F->>C: GET /orders/{userId}
    C-->>F: User's Order History
    F-->>U: Display Orders
```

### 3. Service Health & Monitoring Flow
```mermaid
sequenceDiagram
    participant M as 🔍 Health Monitor
    participant C as 🛒 Checkout Service
    participant I as 📦 Inventory Service
    participant P as 💳 Payment Service
    participant E as 📧 Email Service

    loop Every 30s (Future Enhancement)
        M->>C: GET /health
        C-->>M: {"status": "healthy"}

        M->>I: GET /health
        I-->>M: {"status": "healthy"}

        M->>P: GET /health
        P-->>M: {"status": "healthy"}

        M->>E: GET /health
        E-->>M: {"status": "healthy"}
    end
```

## Service Communication Matrix

| Source Service | Target Service | Endpoint | Purpose | Method |
|----------------|----------------|----------|---------|---------|
| **Frontend** | Inventory | `/inventory/products` | Get product catalog | GET |
| **Frontend** | Inventory | `/inventory/stores` | Get store locations | GET |
| **Frontend** | Checkout | `/checkout/initiate` | Start checkout process | POST |
| **Frontend** | Checkout | `/checkout/complete` | Finalize order | POST |
| **Frontend** | Checkout | `/orders/{userId}` | Get order history | GET |
| **Frontend** | Payment | `/payment/create-intent` | Create payment intent | POST |
| **Frontend** | Payment | `/payment/confirm` | Confirm payment | POST |
| **Frontend** | Email | `/email/send-confirmation` | Send order email | POST |
| **Checkout** | Inventory | `/inventory/reserve` | Reserve stock | POST |
| **Checkout** | Payment | `/payment/create-intent` | Payment processing | POST |
| **Payment** | Email | `/email/send-confirmation` | Trigger notifications | POST |
| **Payment** | Checkout | `/checkout/complete` | Complete order | POST |
| **Payment** | Stripe | Various | Payment processing | POST |
| **Email** | Gmail | SMTP | Send emails | SMTP |

## Technology Stack Overview

```mermaid
graph LR
    subgraph "Frontend Stack"
        NextJS[Next.js 14]
        React[React 18]
        Tailwind[Tailwind CSS]
        TypeScript[TypeScript]
    end

    subgraph "Backend Technologies"
        FastAPI[Python FastAPI]
        SpringBoot[Java Spring Boot]
        Express[Node.js Express]
    end

    subgraph "Future Data Layer"
        MongoDB[MongoDB]
        Redis[Redis Cache]
    end

    subgraph "External APIs"
        Stripe[Stripe Payments]
        Gmail[Gmail SMTP]
    end

    NextJS --> FastAPI
    NextJS --> SpringBoot
    NextJS --> Express

    FastAPI --> MongoDB
    SpringBoot --> MongoDB
    Express --> Redis

    Express --> Stripe
    Express --> Gmail
```

## Deployment Architecture (Current Local Setup)

| Service | Technology | Port | Process | Status |
|---------|------------|------|---------|---------|
| **Frontend** | Next.js | 3000 | `npm run dev` | ✅ Running |
| **Checkout** | Python FastAPI | 8001 | `uvicorn --reload` | ✅ Running |
| **Inventory** | Java Spring Boot | 8080 | `mvn spring-boot:run` | ✅ Running |
| **Payment** | Node.js Express | 3002 | `npm start` | ✅ Running |
| **Email** | Node.js Express | 3003 | `npm start` | ✅ Running |

## Key Architecture Benefits

1. **🔄 Microservices**: Independent scaling and deployment
2. **🔌 API-First**: Clean REST interfaces between services
3. **🔧 Technology Diversity**: Best tool for each job
4. **📈 Scalability**: Each service scales independently
5. **🛡️ Fault Tolerance**: Service failures don't cascade
6. **🔍 Observability**: Individual health endpoints
7. **📱 Responsive**: Mobile-first frontend design
8. **🎨 Modern UI**: Tailwind CSS component system

## Future Enhancements

- **Load Balancer**: Nginx or cloud load balancer
- **API Gateway**: Centralized routing and auth
- **Database Integration**: Replace mock data with MongoDB
- **Redis Caching**: Implement distributed caching
- **Container Orchestration**: Docker + Kubernetes
- **Monitoring**: Prometheus + Grafana
- **CI/CD Pipeline**: Automated testing and deployment