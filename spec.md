## Overview

Build a **Pre-order Web Application** that allows customers to pre-order products online. Customers should be able to:

- View and select products.
- Choose between pick-up or delivery.
- Complete payment online.
- Receive confirmation emails.
- View order history and status.

## Functional Requirements

1. **Product Listing Page**
   - Display a list of products.
   - Each product should include:
     - Thumbnail image
     - Product name
     - Description
     - Quantity selector
     - Available stock
     - Optional: Maximum quantity per order
     - Optional: Hyperlink to view more details (custom link text)
   - Clicking the thumbnail image should show a full-size image in a modal or lightbox.

2. **Fulfillment Option**
   - Customers must select either:
     - **Pick-up at Store**:
       - Allow customers to search for a store by address or select from a list.
     - **Delivery to Address**:
       - Customer can manually input their address.

3. **Authentication**
   - Require sign-in or sign-up before checkout.
   - Provide a simple authentication UI.

4. **Payment**
   - Support online credit card payment via **Stripe**.
   - After successful payment:
     - Send a confirmation email via **Google SMTP (Gmail)** to the customer's email address.

5. **Order Management**
   - Allow signed-in customers to:
     - View order history.
     - Check order status (pick-up/delivery).

6. **Localization**
   - Support multiple languages:
     - English
     - Traditional Chinese

## Non-Functional Requirements

- Responsive design (mobile-first).
- Microservices architecture.
- Secure communication using:
  - JSON Web Tokens (JWT) for authentication.
  - CORS protection.
- Horizontally scalable design.
- Accessibility compliance:
  - Follow **WCAG 2.2** guidelines.

### Race Condition and Stock Handling

- Prevent stock conflicts during high concurrency checkouts using **Redis**.
- Implement a **write-behind strategy** for reserving stock:
  - Reserve stock in Redis cache when a customer starts checkout.
  - Actual inventory updates will be written to the database asynchronously.
- Implement a **write-through strategy** for confirmed orders:
  - Once payment is successful, write to both Redis and database immediately.
- Use a **timeout mechanism** for reservations:
  - If a customer does not complete payment within a configurable time (default: 10 minutes), the reserved stock is released automatically.
  - The timeout value should be configurable per environment.

## Page Layouts

### 1. First Page (Home Page)

- **Header:** Application Name: *Pre-order Website*
- **Section:** Short description of the pre-order system.
- **Section:** Product list
  - Desktop: 3–4 products per row
  - Mobile: 1 product per row
- **Section:** Fulfillment selection (Pick-up or Delivery)
- **Button:** Proceed to Checkout

### 2. Second Page (Authentication)

- **Header:** Application Name: *Pre-order Website*
- **Section:** Sign-in or Sign-up form

### 3. Third Page (Payment)

- **Header:** Application Name: *Pre-order Website*
- **Section:** Payment form for credit card info via Stripe
- **Buttons:**
  - Place Order
  - Cancel

## Color Theme

- Primary colors: Green and White

## Tech Stack

| Component           | Technology               |
|---------------------|--------------------------|
| Frontend            | Next.js, Tailwind CSS    |
| Checkout Service    | Python (FastAPI)         |
| Inventory Service   | Java (Spring Boot)       |
| Payment Service     | Node.js + Stripe         |
| Database            | MongoDB                  |
| Caching             | Redis                    |
| Email Service       | Google SMTP (Gmail)      |
| Payment Gateway     | Stripe                   |