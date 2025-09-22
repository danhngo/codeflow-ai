'use client'

import { useState, useEffect } from 'react'
import ProductCard from '@/components/ProductCard'
import FulfillmentSelector from '@/components/FulfillmentSelector'

interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  stock: number;
  images: string[];
}

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({});
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'pickup' | 'delivery' | null>(null);
  const [fulfillmentDetails, setFulfillmentDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await fetch('http://localhost:8080/inventory/products');
      if (response.ok) {
        const data = await response.json();
        setProducts(data.products || []);
      } else {
        // Fallback to mock data if service is not available
        setProducts([
          {
            id: '1',
            name: 'Premium Coffee Beans',
            description: 'High-quality coffee beans',
            price: 24.99,
            currency: 'USD',
            stock: 100,
            images: ['https://via.placeholder.com/300x200?text=Coffee+Beans']
          },
          {
            id: '2',
            name: 'Artisan Bread',
            description: 'Freshly baked artisan bread',
            price: 8.50,
            currency: 'USD',
            stock: 50,
            images: ['https://via.placeholder.com/300x200?text=Artisan+Bread']
          },
          {
            id: '3',
            name: 'Organic Tea Set',
            description: 'Premium organic tea collection',
            price: 45.00,
            currency: 'USD',
            stock: 25,
            images: ['https://via.placeholder.com/300x200?text=Tea+Set']
          },
          {
            id: '4',
            name: 'Chocolate Cake',
            description: 'Delicious chocolate cake',
            price: 32.00,
            currency: 'USD',
            stock: 15,
            images: ['https://via.placeholder.com/300x200?text=Chocolate+Cake']
          }
        ]);
      }
    } catch (error) {
      console.error('Error fetching products:', error);
      // Use mock data as fallback
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const handleQuantityChange = (productId: string, quantity: number) => {
    setSelectedQuantities(prev => ({
      ...prev,
      [productId]: quantity
    }));
  };

  const handleFulfillmentChange = (method: 'pickup' | 'delivery', details: any) => {
    setFulfillmentMethod(method);
    setFulfillmentDetails(details);
  };

  const calculateTotal = () => {
    return products.reduce((total, product) => {
      const quantity = selectedQuantities[product.id] || 0;
      return total + (product.price * quantity);
    }, 0);
  };

  const getSelectedItems = () => {
    return products.filter(product => selectedQuantities[product.id] > 0);
  };

  const handleProceedToCheckout = () => {
    const selectedItems = getSelectedItems();
    if (selectedItems.length === 0) {
      alert('Please select at least one item');
      return;
    }
    if (!fulfillmentMethod) {
      alert('Please select a fulfillment option');
      return;
    }

    // Store checkout data and navigate to auth page
    localStorage.setItem('checkoutData', JSON.stringify({
      items: selectedItems.map(product => ({
        productId: product.id,
        quantity: selectedQuantities[product.id],
        price: product.price,
        name: product.name
      })),
      fulfillmentMethod,
      fulfillmentDetails,
      total: calculateTotal()
    }));

    window.location.href = '/auth';
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-lg">Loading products...</div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          Welcome to Pre-order Website
        </h1>
        <p className="text-lg text-gray-600">
          Browse our products and pre-order for pickup or delivery
        </p>
      </div>

      {/* Products Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-8">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onQuantityChange={handleQuantityChange}
            selectedQuantity={selectedQuantities[product.id] || 0}
          />
        ))}
      </div>

      {/* Fulfillment Selection */}
      <FulfillmentSelector onSelectionChange={handleFulfillmentChange} />

      {/* Checkout Summary */}
      {getSelectedItems().length > 0 && (
        <div className="mt-8 bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Order Summary</h2>

          <div className="space-y-2 mb-4">
            {getSelectedItems().map((product) => (
              <div key={product.id} className="flex justify-between">
                <span>
                  {product.name} x {selectedQuantities[product.id]}
                </span>
                <span>
                  ${(product.price * selectedQuantities[product.id]).toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t pt-4 mb-4">
            <div className="flex justify-between text-lg font-semibold">
              <span>Total:</span>
              <span>${calculateTotal().toFixed(2)}</span>
            </div>
          </div>

          <button
            onClick={handleProceedToCheckout}
            disabled={!fulfillmentMethod || getSelectedItems().length === 0}
            className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Proceed to Checkout
          </button>
        </div>
      )}
    </div>
  )
}