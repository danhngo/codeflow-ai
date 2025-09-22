const mongoose = require('mongoose');

// MongoDB connection string
const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://admin:password123@localhost:27017/preorder?authSource=admin';

// Connection options
const options = {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
};

async function connectToDatabase() {
  try {
    await mongoose.connect(MONGODB_URL, options);
    console.log('✅ Connected to MongoDB successfully');

    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.log('📕 Disconnected from MongoDB');
    });

    process.on('SIGINT', () => {
      mongoose.connection.close(() => {
        console.log('📕 MongoDB connection closed due to application termination');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('❌ Failed to connect to MongoDB:', error);
    throw error;
  }
}

module.exports = { connectToDatabase };