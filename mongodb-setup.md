# MongoDB Setup & Compass Connection Guide

## 🍃 Setting up MongoDB for Pre-order Application

### Option 1: Local MongoDB with Docker (Recommended)

#### 1. Start MongoDB Container
```bash
# Create a standalone MongoDB container
docker run --name preorder-mongodb \
  -p 27017:27017 \
  -e MONGO_INITDB_ROOT_USERNAME=admin \
  -e MONGO_INITDB_ROOT_PASSWORD=password123 \
  -e MONGO_INITDB_DATABASE=preorder \
  -v mongodb_data:/data/db \
  -d mongo:7

# Or use docker-compose (recommended)
```

#### 2. Docker Compose Configuration
```yaml
# docker-compose.mongodb.yml
version: '3.8'

services:
  mongodb:
    image: mongo:7
    container_name: preorder-mongodb
    restart: always
    ports:
      - "27017:27017"
    environment:
      MONGO_INITDB_ROOT_USERNAME: admin
      MONGO_INITDB_ROOT_PASSWORD: password123
      MONGO_INITDB_DATABASE: preorder
    volumes:
      - mongodb_data:/data/db
      - ./mongodb-init:/docker-entrypoint-initdb.d
    networks:
      - preorder-network

  mongo-express:
    image: mongo-express:latest
    container_name: preorder-mongo-express
    restart: always
    ports:
      - "8081:8081"
    environment:
      ME_CONFIG_MONGODB_ADMINUSERNAME: admin
      ME_CONFIG_MONGODB_ADMINPASSWORD: password123
      ME_CONFIG_MONGODB_URL: mongodb://admin:password123@mongodb:27017/
    depends_on:
      - mongodb
    networks:
      - preorder-network

volumes:
  mongodb_data:

networks:
  preorder-network:
    driver: bridge
```

#### 3. Start MongoDB
```bash
# Using docker-compose
docker-compose -f docker-compose.mongodb.yml up -d

# Check status
docker ps | grep mongo
```

### Option 2: Local MongoDB Installation

#### macOS Installation
```bash
# Using Homebrew
brew tap mongodb/brew
brew install mongodb-community@7.0

# Start MongoDB service
brew services start mongodb/brew/mongodb-community

# Or start manually
mongod --config /opt/homebrew/etc/mongod.conf --fork
```

#### Ubuntu/Linux Installation
```bash
# Import MongoDB GPG key
wget -qO - https://www.mongodb.org/static/pgp/server-7.0.asc | sudo apt-key add -

# Add MongoDB repository
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list

# Update and install
sudo apt-get update
sudo apt-get install -y mongodb-org

# Start MongoDB
sudo systemctl start mongod
sudo systemctl enable mongod
```

---

## 🧭 MongoDB Compass Connection

### 1. Download MongoDB Compass
- Visit: https://www.mongodb.com/products/compass
- Download the appropriate version for your OS
- Install and launch MongoDB Compass

### 2. Connection Strings

#### For Docker MongoDB:
```
mongodb://admin:password123@localhost:27017/preorder?authSource=admin
```

#### For Local MongoDB (no auth):
```
mongodb://localhost:27017/preorder
```

#### For MongoDB Atlas (cloud):
```
mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/preorder?retryWrites=true&w=majority
```

### 3. Connect via MongoDB Compass

1. **Open MongoDB Compass**
2. **Click "New Connection"**
3. **Enter Connection String**:
   ```
   mongodb://admin:password123@localhost:27017/preorder?authSource=admin
   ```
4. **Click "Connect"**

### 4. Expected Database Structure

Once connected, you'll see:
```
📁 preorder (database)
  📄 products (collection)
  📄 orders (collection)
  📄 users (collection)
  📄 stores (collection)
```

---

## 🔧 Integrating Real MongoDB with Services

### 1. Update Inventory Service (Java Spring Boot)

#### Add MongoDB Configuration
```java
// services/inventory/src/main/java/com/preorder/inventory/config/MongoConfig.java
@Configuration
@EnableMongoRepositories
public class MongoConfig {

    @Value("${spring.data.mongodb.uri}")
    private String connectionString;

    @Bean
    public MongoClient mongoClient() {
        return MongoClients.create(connectionString);
    }

    @Bean
    public MongoTemplate mongoTemplate() {
        return new MongoTemplate(mongoClient(), "preorder");
    }
}
```

#### Product Entity
```java
// services/inventory/src/main/java/com/preorder/inventory/model/Product.java
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "products")
public class Product {
    @Id
    private String id;
    private String name;
    private String description;
    private Double price;
    private String currency;
    private List<String> images;
    private Integer stock;
    private Integer maxQuantityPerOrder;
    private Boolean isActive;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private Map<String, LocalizedContent> localizedContent;

    // Constructors, getters, setters...
}

@Data
public class LocalizedContent {
    private String name;
    private String description;
}
```

#### Product Repository
```java
// services/inventory/src/main/java/com/preorder/inventory/repository/ProductRepository.java
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;

public interface ProductRepository extends MongoRepository<Product, String> {

    @Query("{'isActive': true}")
    List<Product> findAllActive();

    @Query("{'isActive': true, 'stock': {$gt: 0}}")
    List<Product> findAllActiveWithStock();

    @Query("{'name': {$regex: ?0, $options: 'i'}}")
    List<Product> findByNameContaining(String name);
}
```

#### Update Application Properties
```properties
# services/inventory/src/main/resources/application.yml
spring:
  data:
    mongodb:
      uri: mongodb://admin:password123@localhost:27017/preorder?authSource=admin
      database: preorder
  application:
    name: inventory-service
server:
  port: 8080

logging:
  level:
    org.springframework.data.mongodb: DEBUG
```

### 2. Update Checkout Service (Python FastAPI)

#### MongoDB Configuration
```python
# services/checkout/app/database.py
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient
import os

MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://admin:password123@localhost:27017/preorder?authSource=admin")

class Database:
    client: AsyncIOMotorClient = None
    database = None

db = Database()

async def get_database() -> AsyncIOMotorClient:
    return db.database

async def connect_to_mongo():
    db.client = AsyncIOMotorClient(MONGODB_URL)
    db.database = db.client.preorder
    print("Connected to MongoDB")

async def close_mongo_connection():
    db.client.close()
    print("Disconnected from MongoDB")
```

#### Order Model with MongoDB
```python
# services/checkout/app/models/order.py
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from datetime import datetime
from typing import List, Optional
from .order import Order, OrderStatus

class OrderRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.collection = database.orders

    async def create_order(self, order_data: dict) -> str:
        order_data["createdAt"] = datetime.utcnow()
        order_data["updatedAt"] = datetime.utcnow()

        result = await self.collection.insert_one(order_data)
        return str(result.inserted_id)

    async def get_order_by_id(self, order_id: str) -> Optional[dict]:
        try:
            order = await self.collection.find_one({"_id": ObjectId(order_id)})
            if order:
                order["_id"] = str(order["_id"])
            return order
        except:
            return None

    async def get_orders_by_user(self, user_id: str) -> List[dict]:
        cursor = self.collection.find({"userId": user_id}).sort("createdAt", -1)
        orders = []
        async for order in cursor:
            order["_id"] = str(order["_id"])
            orders.append(order)
        return orders

    async def update_order_status(self, order_id: str, status: OrderStatus) -> bool:
        try:
            result = await self.collection.update_one(
                {"_id": ObjectId(order_id)},
                {
                    "$set": {
                        "status": status.value,
                        "updatedAt": datetime.utcnow()
                    }
                }
            )
            return result.modified_count > 0
        except:
            return False
```

#### Update Main Application
```python
# services/checkout/app/main.py
from fastapi import FastAPI, Depends
from .database import connect_to_mongo, close_mongo_connection, get_database
from .models.order import OrderRepository

app = FastAPI(title="Checkout Service", version="1.0.0")

@app.on_event("startup")
async def startup_event():
    await connect_to_mongo()

@app.on_event("shutdown")
async def shutdown_event():
    await close_mongo_connection()

@app.post("/orders")
async def create_order(
    order_data: dict,
    database: AsyncIOMotorDatabase = Depends(get_database)
):
    order_repo = OrderRepository(database)
    order_id = await order_repo.create_order(order_data)

    return {
        "success": True,
        "orderId": order_id,
        "message": "Order created successfully"
    }

@app.get("/orders/{user_id}")
async def get_user_orders(
    user_id: str,
    database: AsyncIOMotorDatabase = Depends(get_database)
):
    order_repo = OrderRepository(database)
    orders = await order_repo.get_orders_by_user(user_id)

    return {
        "success": True,
        "orders": orders
    }
```

---

## 🌱 Sample Data Seeding

### 1. Create MongoDB Initialization Script
```javascript
// mongodb-init/01-init-data.js
db = db.getSiblingDB('preorder');

// Create products collection with sample data
db.products.insertMany([
  {
    _id: "1",
    name: "Premium Coffee Beans",
    description: "High-quality coffee beans",
    price: 24.99,
    currency: "USD",
    images: ["https://via.placeholder.com/300x200?text=Premium+Coffee+Beans"],
    stock: 100,
    maxQuantityPerOrder: 10,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    localizedContent: {
      en: {
        name: "Premium Coffee Beans",
        description: "High-quality coffee beans"
      },
      zh: {
        name: "精品咖啡豆",
        description: "高品質咖啡豆"
      }
    }
  },
  {
    _id: "2",
    name: "Artisan Bread",
    description: "Freshly baked artisan bread",
    price: 8.50,
    currency: "USD",
    images: ["https://via.placeholder.com/300x200?text=Artisan+Bread"],
    stock: 50,
    maxQuantityPerOrder: 5,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    localizedContent: {
      en: {
        name: "Artisan Bread",
        description: "Freshly baked artisan bread"
      },
      zh: {
        name: "手工麵包",
        description: "新鮮烘焙手工麵包"
      }
    }
  },
  {
    _id: "3",
    name: "Organic Tea Set",
    description: "Premium organic tea collection",
    price: 45.00,
    currency: "USD",
    images: ["https://via.placeholder.com/300x200?text=Organic+Tea+Set"],
    stock: 25,
    maxQuantityPerOrder: 3,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    localizedContent: {
      en: {
        name: "Organic Tea Set",
        description: "Premium organic tea collection"
      },
      zh: {
        name: "有機茶葉套裝",
        description: "精選有機茶葉收藏"
      }
    }
  },
  {
    _id: "4",
    name: "Chocolate Cake",
    description: "Delicious chocolate cake",
    price: 32.00,
    currency: "USD",
    images: ["https://via.placeholder.com/300x200?text=Chocolate+Cake"],
    stock: 15,
    maxQuantityPerOrder: 2,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    localizedContent: {
      en: {
        name: "Chocolate Cake",
        description: "Delicious chocolate cake"
      },
      zh: {
        name: "巧克力蛋糕",
        description: "美味巧克力蛋糕"
      }
    }
  }
]);

// Create stores collection
db.stores.insertMany([
  {
    _id: "1",
    name: "Downtown Store",
    address: {
      street: "123 Main St",
      city: "Downtown",
      state: "CA",
      zipCode: "90210",
      country: "US"
    },
    coordinates: {
      latitude: 40.7128,
      longitude: -74.0060
    },
    isActive: true,
    operatingHours: {
      monday: { open: "09:00", close: "18:00" },
      tuesday: { open: "09:00", close: "18:00" },
      wednesday: { open: "09:00", close: "18:00" },
      thursday: { open: "09:00", close: "18:00" },
      friday: { open: "09:00", close: "18:00" },
      saturday: { open: "10:00", close: "16:00" },
      sunday: { open: "10:00", close: "16:00" }
    }
  },
  {
    _id: "2",
    name: "Mall Location",
    address: {
      street: "456 Mall Ave",
      city: "Shopping Center",
      state: "CA",
      zipCode: "90211",
      country: "US"
    },
    coordinates: {
      latitude: 40.7589,
      longitude: -73.9851
    },
    isActive: true,
    operatingHours: {
      monday: { open: "10:00", close: "20:00" },
      tuesday: { open: "10:00", close: "20:00" },
      wednesday: { open: "10:00", close: "20:00" },
      thursday: { open: "10:00", close: "20:00" },
      friday: { open: "10:00", close: "21:00" },
      saturday: { open: "10:00", close: "21:00" },
      sunday: { open: "11:00", close: "19:00" }
    }
  }
]);

// Create indexes for better performance
db.products.createIndex({ "name": "text", "description": "text" });
db.products.createIndex({ "isActive": 1 });
db.products.createIndex({ "stock": 1 });

db.orders.createIndex({ "userId": 1 });
db.orders.createIndex({ "status": 1 });
db.orders.createIndex({ "createdAt": -1 });

db.stores.createIndex({ "coordinates": "2dsphere" });
db.stores.createIndex({ "isActive": 1 });

print("✅ Database initialized with sample data and indexes");
```

---

## 🚀 Quick Start Commands

### 1. Start MongoDB with Docker Compose
```bash
# Create the docker-compose file
docker-compose -f docker-compose.mongodb.yml up -d

# Check status
docker-compose -f docker-compose.mongodb.yml ps
```

### 2. Connect with MongoDB Compass
1. Open MongoDB Compass
2. Use connection string: `mongodb://admin:password123@localhost:27017/preorder?authSource=admin`
3. Click "Connect"

### 3. View Your Data
Navigate through:
- `preorder` database
- `products` collection (4 sample products)
- `stores` collection (2 sample stores)
- `orders` collection (will populate as orders are created)

### 4. Alternative: Web Interface
Access Mongo Express at: http://localhost:8081
- Username: admin
- Password: password123

---

## 🔍 Troubleshooting

### Connection Issues
```bash
# Check if MongoDB is running
docker ps | grep mongo

# Check logs
docker logs preorder-mongodb

# Test connection
mongosh "mongodb://admin:password123@localhost:27017/preorder?authSource=admin"
```

### Permission Issues
```bash
# Fix permission issues (macOS/Linux)
sudo chown -R $(whoami) /usr/local/var/mongodb
sudo chown -R $(whoami) /usr/local/var/log/mongodb
```

This setup provides you with a complete MongoDB integration that you can easily connect to via MongoDB Compass to view and manage your data! 🍃