'use client'

import { useState } from 'react'

interface Store {
  id: string;
  name: string;
  address: string;
}

interface FulfillmentSelectorProps {
  onSelectionChange: (method: 'pickup' | 'delivery', details: any) => void;
}

export default function FulfillmentSelector({ onSelectionChange }: FulfillmentSelectorProps) {
  const [method, setMethod] = useState<'pickup' | 'delivery' | null>(null);
  const [selectedStore, setSelectedStore] = useState<string>('');
  const [address, setAddress] = useState({
    street: '',
    city: '',
    state: '',
    zipCode: '',
    country: 'US'
  });

  // Mock stores data
  const stores: Store[] = [
    { id: '1', name: 'Downtown Store', address: '123 Main St, Downtown' },
    { id: '2', name: 'Mall Location', address: '456 Mall Ave, Shopping Center' }
  ];

  const handleMethodChange = (newMethod: 'pickup' | 'delivery') => {
    setMethod(newMethod);
    if (newMethod === 'pickup') {
      onSelectionChange(newMethod, { storeId: selectedStore });
    } else {
      onSelectionChange(newMethod, { address });
    }
  };

  const handleStoreChange = (storeId: string) => {
    setSelectedStore(storeId);
    const store = stores.find(s => s.id === storeId);
    onSelectionChange('pickup', { storeId, storeName: store?.name });
  };

  const handleAddressChange = (field: string, value: string) => {
    const newAddress = { ...address, [field]: value };
    setAddress(newAddress);
    if (method === 'delivery') {
      onSelectionChange('delivery', { address: newAddress });
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <h2 className="text-xl font-semibold mb-4">Fulfillment Options</h2>

      <div className="space-y-4">
        {/* Method Selection */}
        <div className="flex space-x-4">
          <label className="flex items-center">
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={method === 'pickup'}
              onChange={() => handleMethodChange('pickup')}
              className="mr-2"
            />
            Pick-up at Store
          </label>
          <label className="flex items-center">
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={method === 'delivery'}
              onChange={() => handleMethodChange('delivery')}
              className="mr-2"
            />
            Delivery to Address
          </label>
        </div>

        {/* Store Selection */}
        {method === 'pickup' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Store
            </label>
            <select
              value={selectedStore}
              onChange={(e) => handleStoreChange(e.target.value)}
              className="input-field w-full"
            >
              <option value="">Choose a store...</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name} - {store.address}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Address Form */}
        {method === 'delivery' && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Street Address
              </label>
              <input
                type="text"
                value={address.street}
                onChange={(e) => handleAddressChange('street', e.target.value)}
                className="input-field w-full"
                placeholder="123 Main Street"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  City
                </label>
                <input
                  type="text"
                  value={address.city}
                  onChange={(e) => handleAddressChange('city', e.target.value)}
                  className="input-field w-full"
                  placeholder="City"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  State
                </label>
                <input
                  type="text"
                  value={address.state}
                  onChange={(e) => handleAddressChange('state', e.target.value)}
                  className="input-field w-full"
                  placeholder="State"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                ZIP Code
              </label>
              <input
                type="text"
                value={address.zipCode}
                onChange={(e) => handleAddressChange('zipCode', e.target.value)}
                className="input-field w-full"
                placeholder="12345"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}