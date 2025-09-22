'use client'

import { useState, useEffect } from 'react'

interface CheckoutData {
  items: Array<{
    productId: string;
    quantity: number;
    price: number;
    name: string;
  }>;
  fulfillmentMethod: string;
  fulfillmentDetails: any;
  total: number;
}

export default function CheckoutPage() {
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const [user, setUser] = useState<any>(null);
  const [paymentData, setPaymentData] = useState({
    cardNumber: '',
    expiryMonth: '',
    expiryYear: '',
    cvc: '',
    nameOnCard: ''
  });
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    // Load checkout data and user from localStorage
    const storedCheckoutData = localStorage.getItem('checkoutData');
    const storedUser = localStorage.getItem('user');

    if (storedCheckoutData) {
      setCheckoutData(JSON.parse(storedCheckoutData));
    }

    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }

    // Redirect if no checkout data
    if (!storedCheckoutData || !storedUser) {
      window.location.href = '/';
    }
  }, []);

  const handlePaymentInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setPaymentData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);

    try {
      // Mock payment processing
      console.log('Processing payment...', paymentData);

      // Simulate payment processing delay
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Create payment intent (mock)
      const paymentResponse = await fetch('http://localhost:3002/payment/create-intent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(checkoutData!.total * 100), // Convert to cents
          currency: 'usd',
          orderId: `order_${Date.now()}`
        })
      }).catch(() => null);

      let paymentIntentId = `pi_mock_${Date.now()}`;

      if (paymentResponse && paymentResponse.ok) {
        const paymentData = await paymentResponse.json();
        paymentIntentId = paymentData.paymentIntentId;
      }

      // Complete checkout
      const checkoutResponse = await fetch('http://localhost:8001/checkout/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.id,
          items: checkoutData!.items,
          totalAmount: checkoutData!.total,
          fulfillmentMethod: checkoutData!.fulfillmentMethod,
          fulfillmentDetails: checkoutData!.fulfillmentDetails,
          paymentIntentId
        })
      }).catch(() => null);

      let orderId = `order_${Date.now()}`;

      if (checkoutResponse && checkoutResponse.ok) {
        const orderData = await checkoutResponse.json();
        orderId = orderData.orderId;
      }

      // Send confirmation email
      fetch('http://localhost:3003/email/send-confirmation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: user.email,
          orderDetails: {
            orderId,
            items: checkoutData!.items,
            total: checkoutData!.total,
            fulfillmentMethod: checkoutData!.fulfillmentMethod
          },
          language: user.preferredLanguage || 'en'
        })
      }).catch(console.error);

      // Clear checkout data
      localStorage.removeItem('checkoutData');

      // Show success message
      alert(`Order placed successfully! Order ID: ${orderId}`);

      // Redirect to orders page
      window.location.href = '/orders';

    } catch (error) {
      console.error('Checkout error:', error);
      alert('There was an error processing your order. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  const handleCancel = () => {
    if (confirm('Are you sure you want to cancel your order?')) {
      localStorage.removeItem('checkoutData');
      window.location.href = '/';
    }
  };

  if (!checkoutData || !user) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Checkout</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Order Summary */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Order Summary</h2>

          <div className="space-y-3 mb-4">
            {checkoutData.items.map((item) => (
              <div key={item.productId} className="flex justify-between">
                <span>{item.name} x {item.quantity}</span>
                <span>${(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="border-t pt-4 mb-4">
            <div className="flex justify-between text-lg font-semibold">
              <span>Total:</span>
              <span>${checkoutData.total.toFixed(2)}</span>
            </div>
          </div>

          <div className="border-t pt-4">
            <h3 className="font-medium mb-2">Fulfillment:</h3>
            <p className="text-gray-600">
              {checkoutData.fulfillmentMethod === 'pickup' ? 'Store Pickup' : 'Delivery'}
              {checkoutData.fulfillmentDetails.storeName && (
                <span> at {checkoutData.fulfillmentDetails.storeName}</span>
              )}
            </p>
          </div>
        </div>

        {/* Payment Form */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Payment Information</h2>

          <form onSubmit={handlePlaceOrder} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Card Number
              </label>
              <input
                type="text"
                name="cardNumber"
                value={paymentData.cardNumber}
                onChange={handlePaymentInputChange}
                required
                className="input-field w-full"
                placeholder="1234 5678 9012 3456"
                maxLength={19}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Month
                </label>
                <select
                  name="expiryMonth"
                  value={paymentData.expiryMonth}
                  onChange={handlePaymentInputChange}
                  required
                  className="input-field w-full"
                >
                  <option value="">MM</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map(month => (
                    <option key={month} value={month.toString().padStart(2, '0')}>
                      {month.toString().padStart(2, '0')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Year
                </label>
                <select
                  name="expiryYear"
                  value={paymentData.expiryYear}
                  onChange={handlePaymentInputChange}
                  required
                  className="input-field w-full"
                >
                  <option value="">YYYY</option>
                  {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() + i).map(year => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  CVC
                </label>
                <input
                  type="text"
                  name="cvc"
                  value={paymentData.cvc}
                  onChange={handlePaymentInputChange}
                  required
                  className="input-field w-full"
                  placeholder="123"
                  maxLength={4}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Name on Card
              </label>
              <input
                type="text"
                name="nameOnCard"
                value={paymentData.nameOnCard}
                onChange={handlePaymentInputChange}
                required
                className="input-field w-full"
                placeholder="John Doe"
              />
            </div>

            <div className="flex space-x-4 pt-6">
              <button
                type="button"
                onClick={handleCancel}
                className="flex-1 btn-secondary"
                disabled={processing}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 btn-primary"
                disabled={processing}
              >
                {processing ? 'Processing...' : 'Place Order'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}