const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  paymentIntentId: {
    type: String,
    required: true,
    unique: true
  },
  orderId: {
    type: String,
    required: true
  },
  userId: {
    type: String,
    required: false // May not always have user ID for guest checkouts
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    required: true,
    default: 'USD',
    uppercase: true
  },
  status: {
    type: String,
    required: true,
    enum: [
      'requires_payment_method',
      'requires_confirmation',
      'requires_action',
      'processing',
      'requires_capture',
      'succeeded',
      'canceled',
      'failed'
    ],
    default: 'requires_payment_method'
  },
  paymentMethod: {
    type: String,
    enum: ['card', 'bank_transfer', 'apple_pay', 'google_pay', 'other'],
    default: 'card'
  },
  clientSecret: {
    type: String,
    required: true
  },
  stripePaymentIntentId: {
    type: String,
    required: false // For integration with actual Stripe
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  failureReason: {
    type: String,
    required: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  confirmedAt: {
    type: Date,
    required: false
  }
}, {
  collection: 'payments',
  timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' }
});

// Indexes for better performance
paymentSchema.index({ paymentIntentId: 1 });
paymentSchema.index({ orderId: 1 });
paymentSchema.index({ userId: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ createdAt: -1 });

// Instance methods
paymentSchema.methods.markAsSucceeded = function() {
  this.status = 'succeeded';
  this.confirmedAt = new Date();
  return this.save();
};

paymentSchema.methods.markAsFailed = function(reason) {
  this.status = 'failed';
  this.failureReason = reason;
  return this.save();
};

// Static methods
paymentSchema.statics.findByOrderId = function(orderId) {
  return this.find({ orderId });
};

paymentSchema.statics.findByUserId = function(userId) {
  return this.find({ userId }).sort({ createdAt: -1 });
};

paymentSchema.statics.getSuccessfulPayments = function() {
  return this.find({ status: 'succeeded' }).sort({ createdAt: -1 });
};

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = Payment;