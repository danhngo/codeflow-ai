export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export type FulfillmentMethod = 'pickup' | 'delivery';

export interface OrderItem {
  productId: string;
  quantity: number;
  priceAtTime: number;
  currency: string;
  productName: string;
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface FulfillmentDetails {
  storeId?: string;
  storeName?: string;
  address?: Address;
}

export interface Order {
  id: string;
  userId: string;
  status: OrderStatus;
  items: OrderItem[];
  fulfillmentMethod: FulfillmentMethod;
  fulfillmentDetails: FulfillmentDetails;
  totalAmount: number;
  currency: string;
  paymentIntentId?: string;
  createdAt: Date;
  updatedAt: Date;
  language: string;
}

export interface CreateOrderRequest {
  items: Array<{
    productId: string;
    quantity: number;
  }>;
  fulfillmentMethod: FulfillmentMethod;
  fulfillmentDetails: FulfillmentDetails;
  language: string;
}