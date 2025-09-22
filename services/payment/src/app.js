const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const { connectToDatabase } = require('./database');
const Payment = require('./models/Payment');

const app = express();
const PORT = process.env.PORT || 3002;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.raw({ type: 'application/json' }));

// Initialize database connection
connectToDatabase().catch(console.error);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'payment',
    database: 'mongodb'
  });
});

// Create payment intent
app.post('/payment/create-intent', async (req, res) => {
  try {
    const { amount, currency = 'USD', orderId, userId } = req.body;

    if (!amount || !orderId) {
      return res.status(400).json({ error: 'Amount and orderId are required' });
    }

    const paymentIntentId = `pi_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const clientSecret = `${paymentIntentId}_secret_${Math.random().toString(36).substr(2, 9)}`;

    const payment = new Payment({
      paymentIntentId,
      orderId,
      userId,
      amount,
      currency: currency.toUpperCase(),
      clientSecret,
      status: 'requires_payment_method'
    });

    await payment.save();

    res.json({
      paymentIntentId,
      clientSecret,
      status: 'requires_payment_method'
    });
  } catch (error) {
    console.error('Payment intent creation error:', error);
    res.status(500).json({ error: 'Failed to create payment intent' });
  }
});

// Confirm payment
app.post('/payment/confirm', async (req, res) => {
  try {
    const { paymentIntentId } = req.body;

    const payment = await Payment.findOne({ paymentIntentId });
    if (!payment) {
      return res.status(404).json({ error: 'Payment intent not found' });
    }

    await payment.markAsSucceeded();

    res.json({
      paymentIntentId,
      status: 'succeeded'
    });
  } catch (error) {
    console.error('Payment confirmation error:', error);
    res.status(500).json({ error: 'Failed to confirm payment' });
  }
});

// Get payment by ID
app.get('/payment/:paymentIntentId', async (req, res) => {
  try {
    const { paymentIntentId } = req.params;

    const payment = await Payment.findOne({ paymentIntentId });
    if (!payment) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    res.json({
      paymentIntentId: payment.paymentIntentId,
      orderId: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      createdAt: payment.createdAt,
      confirmedAt: payment.confirmedAt
    });
  } catch (error) {
    console.error('Payment retrieval error:', error);
    res.status(500).json({ error: 'Failed to retrieve payment' });
  }
});

// Get payments by order ID
app.get('/payment/order/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;

    const payments = await Payment.findByOrderId(orderId);
    res.json({ payments });
  } catch (error) {
    console.error('Payment retrieval error:', error);
    res.status(500).json({ error: 'Failed to retrieve payments' });
  }
});

// Get payments by user ID
app.get('/payment/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const payments = await Payment.findByUserId(userId);
    res.json({ payments });
  } catch (error) {
    console.error('Payment retrieval error:', error);
    res.status(500).json({ error: 'Failed to retrieve user payments' });
  }
});

// Webhook handler (simplified)
app.post('/payment/webhook', async (req, res) => {
  try {
    console.log('Webhook received:', req.body);

    const { paymentIntentId, status, failureReason } = req.body;

    if (paymentIntentId) {
      const payment = await Payment.findOne({ paymentIntentId });
      if (payment) {
        if (status === 'succeeded') {
          await payment.markAsSucceeded();
        } else if (status === 'failed') {
          await payment.markAsFailed(failureReason);
        } else {
          payment.status = status;
          await payment.save();
        }
      }
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(400).json({ error: 'Webhook failed' });
  }
});

app.listen(PORT, () => {
  console.log(`Payment service running on port ${PORT}`);
});

module.exports = app;