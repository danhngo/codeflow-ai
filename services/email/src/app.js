const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3003;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'email' });
});

// Send confirmation email
app.post('/email/send-confirmation', async (req, res) => {
  try {
    const { to, orderDetails, language = 'en' } = req.body;

    // Mock email sending
    console.log(`Sending confirmation email to: ${to}`);
    console.log(`Order details:`, orderDetails);
    console.log(`Language: ${language}`);

    // Simulate email processing delay
    setTimeout(() => {
      console.log(`Email sent successfully to ${to}`);
    }, 1000);

    res.json({
      success: true,
      message: 'Confirmation email sent',
      emailId: `email_${Date.now()}`
    });
  } catch (error) {
    console.error('Email sending error:', error);
    res.status(500).json({ error: 'Failed to send email' });
  }
});

// Send status update email
app.post('/email/send-status-update', async (req, res) => {
  try {
    const { to, orderDetails, status, language = 'en' } = req.body;

    console.log(`Sending status update email to: ${to}`);
    console.log(`Status: ${status}`);
    console.log(`Order details:`, orderDetails);

    res.json({
      success: true,
      message: 'Status update email sent',
      emailId: `email_${Date.now()}`
    });
  } catch (error) {
    console.error('Email sending error:', error);
    res.status(500).json({ error: 'Failed to send status update' });
  }
});

app.listen(PORT, () => {
  console.log(`Email service running on port ${PORT}`);
});

module.exports = app;