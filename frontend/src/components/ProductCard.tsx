'use client'

import Image from 'next/image'
import { useState } from 'react'

interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  stock: number;
  images: string[];
}

interface ProductCardProps {
  product: Product;
  onQuantityChange: (productId: string, quantity: number) => void;
  selectedQuantity: number;
}

export default function ProductCard({ product, onQuantityChange, selectedQuantity }: ProductCardProps) {
  const [imageModalOpen, setImageModalOpen] = useState(false);

  const handleQuantityChange = (change: number) => {
    const newQuantity = Math.max(0, Math.min(selectedQuantity + change, product.stock));
    onQuantityChange(product.id, newQuantity);
  };

  return (
    <>
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="relative h-48 cursor-pointer" onClick={() => setImageModalOpen(true)}>
          <Image
            src={product.images[0] || '/placeholder.jpg'}
            alt={product.name}
            fill
            className="object-cover"
          />
        </div>

        <div className="p-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            {product.name}
          </h3>
          <p className="text-gray-600 text-sm mb-3">
            {product.description}
          </p>

          <div className="flex items-center justify-between mb-4">
            <span className="text-xl font-bold text-primary-600">
              ${product.price.toFixed(2)}
            </span>
            <span className="text-sm text-gray-500">
              Stock: {product.stock}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <button
                onClick={() => handleQuantityChange(-1)}
                disabled={selectedQuantity <= 0}
                className="w-8 h-8 rounded-full bg-gray-200 hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                -
              </button>
              <span className="w-8 text-center font-medium">{selectedQuantity}</span>
              <button
                onClick={() => handleQuantityChange(1)}
                disabled={selectedQuantity >= product.stock}
                className="w-8 h-8 rounded-full bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white flex items-center justify-center"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Image Modal */}
      {imageModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50" onClick={() => setImageModalOpen(false)}>
          <div className="relative max-w-4xl max-h-4xl">
            <button
              onClick={() => setImageModalOpen(false)}
              className="absolute top-4 right-4 text-white text-2xl z-10"
            >
              ×
            </button>
            <Image
              src={product.images[0] || '/placeholder.jpg'}
              alt={product.name}
              width={800}
              height={600}
              className="object-contain"
            />
          </div>
        </div>
      )}
    </>
  )
}