'use client'

import { useState, useEffect } from 'react'

interface Order {
  id: string;
  items: Array<{
    productId: string;
    quantity: number;
    price: number;
    name: string;
  }>;
  totalAmount: number;
  status: string;
  paymentIntentId?: string;
  fulfillmentMethod: string;
  createdAt?: string;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
      fetchOrders(JSON.parse(storedUser).id);
    } else {
      window.location.href = '/auth';
    }
  }, []);

  const fetchOrders = async (userId: string) => {
    try {
      const response = await fetch(`http://localhost:8001/orders/${userId}`);
      if (response.ok) {
        const data = await response.json();
        setOrders(data.orders || []);
      } else {
        // Mock orders for demo
        setOrders([
          {
            id: 'order_demo_1',
            items: [
              { productId: '1', quantity: 2, price: 24.99, name: 'Premium Coffee Beans' },
              { productId: '2', quantity: 1, price: 8.50, name: 'Artisan Bread' }
            ],
            totalAmount: 58.48,
            status: 'confirmed',
            fulfillmentMethod: 'pickup',
            createdAt: new Date().toISOString()
          }
        ]);
      }
    } catch (error) {
      console.error('Error fetching orders:', error);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 'bg-green-100 text-green-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'completed':
        return 'bg-blue-100 text-blue-800';
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-lg">Loading orders...</div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900">My Orders</h1>
        <a
          href="/"
          className="btn-primary"
        >
          Continue Shopping
        </a>
      </div>

      {orders.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-gray-500 text-lg mb-4">You haven't placed any orders yet.</div>
          <a href="/" className="btn-primary">
            Start Shopping
          </a>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => (
            <div key={order.id} className="bg-white rounded-lg shadow-md p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Order #{order.id}
                  </h2>
                  {order.createdAt && (
                    <p className="text-sm text-gray-600">
                      Placed on {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <div className="flex items-center space-x-4">
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(order.status)}`}>
                    {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                  </span>
                  <span className="text-lg font-semibold text-gray-900">
                    ${order.totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="border-t pt-4">
                <h3 className="font-medium mb-2">Items:</h3>
                <div className="space-y-2">
                  {order.items.map((item, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span>{item.name} x {item.quantity}</span>
                      <span>${(item.price * item.quantity).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t pt-4 mt-4">
                <div className="flex justify-between items-center text-sm">
                  <div>
                    <span className="font-medium">Fulfillment: </span>
                    <span className="text-gray-600">
                      {order.fulfillmentMethod === 'pickup' ? 'Store Pickup' : 'Delivery'}
                    </span>
                  </div>
                  {order.paymentIntentId && (
                    <div className="text-gray-600">
                      Payment ID: {order.paymentIntentId}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}