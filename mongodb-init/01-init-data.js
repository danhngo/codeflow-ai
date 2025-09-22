db = db.getSiblingDB('preorder');

// Create products collection with sample data
db.products.insertMany([
  {
    _id: "1",
    name: "Premium Coffee Beans",
    description: "High-quality coffee beans sourced from sustainable farms",
    price: 24.99,
    currency: "USD",
    images: ["https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=300&h=200&fit=crop"],
    stock: 100,
    maxQuantityPerOrder: 10,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: "beverages",
    localizedContent: {
      en: {
        name: "Premium Coffee Beans",
        description: "High-quality coffee beans sourced from sustainable farms"
      },
      zh: {
        name: "精品咖啡豆",
        description: "來自永續農場的高品質咖啡豆"
      }
    }
  },
  {
    _id: "2",
    name: "Artisan Bread",
    description: "Freshly baked artisan bread with organic ingredients",
    price: 8.50,
    currency: "USD",
    images: ["https://images.unsplash.com/photo-1549931319-a545dcf3bc73?w=300&h=200&fit=crop"],
    stock: 50,
    maxQuantityPerOrder: 5,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: "bakery",
    localizedContent: {
      en: {
        name: "Artisan Bread",
        description: "Freshly baked artisan bread with organic ingredients"
      },
      zh: {
        name: "手工麵包",
        description: "使用有機食材新鮮烘焙的手工麵包"
      }
    }
  },
  {
    _id: "3",
    name: "Organic Tea Set",
    description: "Premium organic tea collection from mountain regions",
    price: 45.00,
    currency: "USD",
    images: ["https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=300&h=200&fit=crop"],
    stock: 25,
    maxQuantityPerOrder: 3,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: "beverages",
    localizedContent: {
      en: {
        name: "Organic Tea Set",
        description: "Premium organic tea collection from mountain regions"
      },
      zh: {
        name: "有機茶葉套裝",
        description: "來自山區的精選有機茶葉收藏"
      }
    }
  },
  {
    _id: "4",
    name: "Chocolate Cake",
    description: "Rich chocolate cake made with Belgian chocolate",
    price: 32.00,
    currency: "USD",
    images: ["https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=300&h=200&fit=crop"],
    stock: 15,
    maxQuantityPerOrder: 2,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: "desserts",
    localizedContent: {
      en: {
        name: "Chocolate Cake",
        description: "Rich chocolate cake made with Belgian chocolate"
      },
      zh: {
        name: "巧克力蛋糕",
        description: "使用比利時巧克力製作的濃郁巧克力蛋糕"
      }
    }
  },
  {
    _id: "5",
    name: "Fresh Pasta Kit",
    description: "Handmade pasta with authentic Italian sauce",
    price: 18.75,
    currency: "USD",
    images: ["https://images.unsplash.com/photo-1621996346565-e3dbc353d2e5?w=300&h=200&fit=crop"],
    stock: 35,
    maxQuantityPerOrder: 4,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: "meals",
    localizedContent: {
      en: {
        name: "Fresh Pasta Kit",
        description: "Handmade pasta with authentic Italian sauce"
      },
      zh: {
        name: "新鮮義大利麵套組",
        description: "手工製作的義大利麵搭配正宗義式醬料"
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
      street: "123 Main Street",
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
    phone: "+1-555-123-4567",
    email: "downtown@preorder.com",
    operatingHours: {
      monday: { open: "09:00", close: "18:00" },
      tuesday: { open: "09:00", close: "18:00" },
      wednesday: { open: "09:00", close: "18:00" },
      thursday: { open: "09:00", close: "18:00" },
      friday: { open: "09:00", close: "18:00" },
      saturday: { open: "10:00", close: "16:00" },
      sunday: { open: "10:00", close: "16:00" }
    },
    createdAt: new Date()
  },
  {
    _id: "2",
    name: "Mall Location",
    address: {
      street: "456 Shopping Mall Ave",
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
    phone: "+1-555-987-6543",
    email: "mall@preorder.com",
    operatingHours: {
      monday: { open: "10:00", close: "20:00" },
      tuesday: { open: "10:00", close: "20:00" },
      wednesday: { open: "10:00", close: "20:00" },
      thursday: { open: "10:00", close: "20:00" },
      friday: { open: "10:00", close: "21:00" },
      saturday: { open: "10:00", close: "21:00" },
      sunday: { open: "11:00", close: "19:00" }
    },
    createdAt: new Date()
  },
  {
    _id: "3",
    name: "Suburban Branch",
    address: {
      street: "789 Oak Avenue",
      city: "Suburbia",
      state: "CA",
      zipCode: "90212",
      country: "US"
    },
    coordinates: {
      latitude: 40.7831,
      longitude: -73.9712
    },
    isActive: true,
    phone: "+1-555-456-7890",
    email: "suburban@preorder.com",
    operatingHours: {
      monday: { open: "08:00", close: "17:00" },
      tuesday: { open: "08:00", close: "17:00" },
      wednesday: { open: "08:00", close: "17:00" },
      thursday: { open: "08:00", close: "17:00" },
      friday: { open: "08:00", close: "17:00" },
      saturday: { open: "09:00", close: "15:00" },
      sunday: { open: "10:00", close: "14:00" }
    },
    createdAt: new Date()
  }
]);

// Create sample users
db.users.insertMany([
  {
    _id: "user1",
    email: "john.doe@example.com",
    firstName: "John",
    lastName: "Doe",
    preferredLanguage: "en",
    createdAt: new Date(),
    lastLoginAt: new Date(),
    isActive: true,
    address: {
      street: "123 Customer St",
      city: "San Francisco",
      state: "CA",
      zipCode: "94105",
      country: "US"
    }
  },
  {
    _id: "user2",
    email: "jane.smith@example.com",
    firstName: "Jane",
    lastName: "Smith",
    preferredLanguage: "en",
    createdAt: new Date(),
    lastLoginAt: new Date(),
    isActive: true,
    address: {
      street: "456 Buyer Ave",
      city: "Los Angeles",
      state: "CA",
      zipCode: "90210",
      country: "US"
    }
  },
  {
    _id: "user3",
    email: "李小明@example.com",
    firstName: "小明",
    lastName: "李",
    preferredLanguage: "zh",
    createdAt: new Date(),
    lastLoginAt: new Date(),
    isActive: true,
    address: {
      street: "789 Traditional Way",
      city: "San Francisco",
      state: "CA",
      zipCode: "94108",
      country: "US"
    }
  }
]);

// Create sample orders
db.orders.insertMany([
  {
    _id: ObjectId(),
    userId: "user1",
    status: "confirmed",
    items: [
      {
        productId: "1",
        productName: "Premium Coffee Beans",
        quantity: 2,
        priceAtTime: 24.99,
        currency: "USD"
      },
      {
        productId: "2",
        productName: "Artisan Bread",
        quantity: 1,
        priceAtTime: 8.50,
        currency: "USD"
      }
    ],
    fulfillmentMethod: "pickup",
    fulfillmentDetails: {
      storeId: "1",
      storeName: "Downtown Store"
    },
    totalAmount: 58.48,
    currency: "USD",
    paymentIntentId: "pi_test_12345",
    language: "en",
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
    updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
  },
  {
    _id: ObjectId(),
    userId: "user2",
    status: "completed",
    items: [
      {
        productId: "3",
        productName: "Organic Tea Set",
        quantity: 1,
        priceAtTime: 45.00,
        currency: "USD"
      }
    ],
    fulfillmentMethod: "delivery",
    fulfillmentDetails: {
      address: {
        street: "456 Buyer Ave",
        city: "Los Angeles",
        state: "CA",
        zipCode: "90210",
        country: "US"
      }
    },
    totalAmount: 45.00,
    currency: "USD",
    paymentIntentId: "pi_test_67890",
    language: "en",
    createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // 1 day ago
    updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
  },
  {
    _id: ObjectId(),
    userId: "user3",
    status: "pending",
    items: [
      {
        productId: "4",
        productName: "Chocolate Cake",
        quantity: 1,
        priceAtTime: 32.00,
        currency: "USD"
      },
      {
        productId: "5",
        productName: "Fresh Pasta Kit",
        quantity: 2,
        priceAtTime: 18.75,
        currency: "USD"
      }
    ],
    fulfillmentMethod: "pickup",
    fulfillmentDetails: {
      storeId: "2",
      storeName: "Mall Location"
    },
    totalAmount: 69.50,
    currency: "USD",
    paymentIntentId: "pi_test_54321",
    language: "zh",
    createdAt: new Date(Date.now() - 6 * 60 * 60 * 1000), // 6 hours ago
    updatedAt: new Date(Date.now() - 6 * 60 * 60 * 1000)
  }
]);

// Create analytics collection for KPI tracking
db.analytics.insertMany([
  {
    date: new Date().toISOString().split('T')[0],
    totalOrders: 3,
    totalRevenue: 172.98,
    averageOrderValue: 57.66,
    fulfillmentBreakdown: {
      pickup: 2,
      delivery: 1
    },
    statusBreakdown: {
      pending: 1,
      confirmed: 1,
      completed: 1,
      cancelled: 0
    },
    createdAt: new Date()
  }
]);

// Create indexes for better performance
db.products.createIndex({ "name": "text", "description": "text" });
db.products.createIndex({ "isActive": 1 });
db.products.createIndex({ "stock": 1 });
db.products.createIndex({ "category": 1 });

db.orders.createIndex({ "userId": 1 });
db.orders.createIndex({ "status": 1 });
db.orders.createIndex({ "createdAt": -1 });
db.orders.createIndex({ "fulfillmentMethod": 1 });

db.stores.createIndex({ "coordinates": "2dsphere" });
db.stores.createIndex({ "isActive": 1 });

db.users.createIndex({ "email": 1 }, { unique: true });
db.users.createIndex({ "isActive": 1 });

db.analytics.createIndex({ "date": 1 }, { unique: true });

print("✅ Database 'preorder' initialized successfully!");
print("📊 Collections created:");
print("   - products: 5 sample products");
print("   - stores: 3 store locations");
print("   - users: 3 sample users");
print("   - orders: 3 sample orders");
print("   - analytics: Daily KPI data");
print("🔍 Indexes created for optimal performance");
print("🌐 Ready for MongoDB Compass connection!");