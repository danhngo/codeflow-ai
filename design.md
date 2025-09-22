# Design Document

## Overview

The Pre-order Web Application is designed as a microservices-based e-commerce platform that enables customers to pre-order products with flexible fulfillment options. The system architecture consists of a Next.js frontend with four dedicated backend services handling checkout, inventory, payment, and email functionality. The design emphasizes scalability, security, and real-time inventory management with Redis-based concurrency control.

## Steering Document Alignment

### Technical Standards (tech.md)
The design follows modern microservices architecture patterns with:
- RESTful API design for service communication
- JWT-based authentication for secure sessions
- Database-per-service pattern for data isolation
- Event-driven communication for inventory updates
- Containerized deployment for scalability

### Project Structure (structure.md)
Implementation will follow microservices organization:
- Frontend application in dedicated Next.js project
- Each service in separate directories with independent deployment
- Shared utilities and types in common packages
- Infrastructure configuration in dedicated directories

## Code Reuse Analysis

### Existing Components to Leverage
- **Next.js App Router**: Leverage built-in routing and server components for optimal performance
- **Tailwind CSS Components**: Use pre-built responsive components and utility classes
- **Stripe SDK**: Integrate existing Stripe libraries for secure payment processing
- **MongoDB Drivers**: Utilize established database connection patterns
- **Redis Client Libraries**: Leverage existing caching and session management utilities

### Integration Points
- **Stripe Payment Gateway**: Integrate with Stripe's payment processing APIs
- **Google SMTP Service**: Connect with Gmail SMTP for transactional emails
- **MongoDB Atlas**: Utilize cloud database services for scalability
- **Redis Cloud**: Integrate with managed Redis for caching and session storage

## Architecture

The system follows a microservices architecture with clear separation of concerns and independent scaling capabilities.

```mermaid
graph TD
    A[Next.js Frontend] --> B[Authentication Service]
    A --> C[Checkout Service - Python/FastAPI]
    A --> D[Inventory Service - Java/Spring Boot]
    A --> E[Payment Service - Node.js]

    C --> F[MongoDB - Orders]
    D --> G[MongoDB - Products]
    E --> H[Stripe API]

    C --> I[Redis Cache]
    D --> I
    E --> I

    E --> J[Email Service - Gmail SMTP]

    K[Load Balancer] --> A
    K --> C
    K --> D
    K --> E

    L[CDN] --> A
```

## Components and Interfaces

### Frontend Application (Next.js)
- **Purpose:** User interface for product browsing, checkout flow, and order management
- **Interfaces:**
  - `/api/products` - Product listing and details
  - `/api/auth` - Authentication endpoints
  - `/api/orders` - Order management
  - `/api/checkout` - Checkout process
- **Dependencies:** Authentication, Checkout, Inventory, and Payment services
- **Reuses:** Next.js App Router, Tailwind CSS components, React hooks for state management

### Checkout Service (Python/FastAPI)
- **Purpose:** Orchestrates the checkout process, manages cart state, and coordinates with other services
- **Interfaces:**
  - `POST /checkout/initiate` - Start checkout process
  - `POST /checkout/reserve-stock` - Reserve inventory items
  - `POST /checkout/complete` - Finalize order after payment
  - `DELETE /checkout/cancel` - Cancel checkout and release stock
- **Dependencies:** Inventory Service, Payment Service, Redis cache
- **Reuses:** FastAPI framework, Pydantic models, MongoDB async drivers

### Inventory Service (Java/Spring Boot)
- **Purpose:** Manages product catalog, stock levels, and inventory reservations
- **Interfaces:**
  - `GET /inventory/products` - Retrieve product listings
  - `GET /inventory/products/{id}` - Get product details
  - `POST /inventory/reserve` - Reserve stock for checkout
  - `POST /inventory/confirm` - Confirm stock allocation
  - `POST /inventory/release` - Release reserved stock
- **Dependencies:** MongoDB for persistence, Redis for caching
- **Reuses:** Spring Boot framework, Spring Data MongoDB, Spring Cache

### Payment Service (Node.js)
- **Purpose:** Handles payment processing through Stripe and triggers confirmation workflows
- **Interfaces:**
  - `POST /payment/create-intent` - Create Stripe payment intent
  - `POST /payment/confirm` - Confirm successful payment
  - `POST /payment/webhook` - Handle Stripe webhooks
- **Dependencies:** Stripe API, Email Service, Checkout Service
- **Reuses:** Express.js framework, Stripe Node.js SDK, nodemailer

### Email Service (Internal Module)
- **Purpose:** Sends transactional emails for order confirmations and updates
- **Interfaces:**
  - `POST /email/send-confirmation` - Send order confirmation email
  - `POST /email/send-status-update` - Send order status updates
- **Dependencies:** Google SMTP (Gmail)
- **Reuses:** Nodemailer library, HTML email templates

## Data Models

### Product Model (Inventory Service)
```javascript
{
  id: ObjectId,
  name: String,
  description: String,
  price: Number,
  currency: String,
  images: [String], // URLs to product images
  stock: Number,
  maxQuantityPerOrder: Number (optional),
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date,
  localizedContent: {
    en: { name: String, description: String },
    zh: { name: String, description: String }
  }
}
```

### Order Model (Checkout Service)
```javascript
{
  id: ObjectId,
  userId: ObjectId,
  status: String, // "pending", "confirmed", "completed", "cancelled"
  items: [{
    productId: ObjectId,
    quantity: Number,
    priceAtTime: Number,
    currency: String
  }],
  fulfillmentMethod: String, // "pickup", "delivery"
  fulfillmentDetails: {
    storeId: ObjectId (for pickup),
    address: Object (for delivery)
  },
  totalAmount: Number,
  currency: String,
  paymentIntentId: String,
  createdAt: Date,
  updatedAt: Date,
  language: String
}
```

### User Model (Authentication Service)
```javascript
{
  id: ObjectId,
  email: String,
  passwordHash: String,
  firstName: String,
  lastName: String,
  preferredLanguage: String, // "en", "zh"
  createdAt: Date,
  lastLoginAt: Date,
  isActive: Boolean
}
```

### Store Model (Inventory Service)
```javascript
{
  id: ObjectId,
  name: String,
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  coordinates: {
    latitude: Number,
    longitude: Number
  },
  isActive: Boolean,
  operatingHours: Object
}
```

### Stock Reservation (Redis Cache)
```javascript
{
  key: "reservation:{userId}:{sessionId}",
  value: {
    productId: ObjectId,
    quantity: Number,
    reservedAt: Timestamp,
    expiresAt: Timestamp
  },
  ttl: 600 // 10 minutes default
}
```

## Error Handling

### Error Scenarios
1. **Stock Unavailability During Checkout**
   - **Handling:** Return HTTP 409 with specific product and available quantity
   - **User Impact:** Display "Insufficient stock" message with available quantities

2. **Payment Processing Failure**
   - **Handling:** Log error, release reserved stock, return HTTP 402 with safe error message
   - **User Impact:** Show "Payment failed" message with retry option

3. **Service Unavailability**
   - **Handling:** Implement circuit breaker pattern, return HTTP 503 with retry-after header
   - **User Impact:** Display "Service temporarily unavailable" with estimated recovery time

4. **Stock Reservation Timeout**
   - **Handling:** Automatic cleanup via Redis TTL, send notification to frontend
   - **User Impact:** Show session timeout message and redirect to product selection

5. **Email Delivery Failure**
   - **Handling:** Queue for retry with exponential backoff, log for manual intervention
   - **User Impact:** Order confirmation shown on-screen, email retry notice if applicable

6. **Authentication Token Expiry**
   - **Handling:** Return HTTP 401, trigger token refresh flow
   - **User Impact:** Seamless re-authentication or redirect to login

## Testing Strategy

### Unit Testing
- **Frontend:** Jest and React Testing Library for component testing
- **Backend Services:** Service-specific frameworks (pytest for FastAPI, JUnit for Spring Boot, Jest for Node.js)
- **Key Components:** Payment processing, inventory reservation logic, authentication flows

### Integration Testing
- **API Contract Testing:** Ensure service interfaces remain compatible
- **Database Integration:** Test data persistence and retrieval across services
- **Redis Caching:** Verify cache invalidation and timeout mechanisms
- **Key Flows:** Complete checkout process, stock reservation and release, payment processing

### End-to-End Testing
- **Playwright/Cypress:** Full user journey automation
- **User Scenarios:**
  - Complete purchase flow with pickup option
  - Complete purchase flow with delivery option
  - Concurrent checkout with limited stock
  - Authentication and order history access
  - Multi-language interface testing
- **Performance Testing:** Load testing for concurrent stock reservations