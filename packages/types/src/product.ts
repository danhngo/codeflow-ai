export interface LocalizedContent {
  name: string;
  description: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  images: string[];
  stock: number;
  maxQuantityPerOrder?: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  localizedContent: {
    en: LocalizedContent;
    zh: LocalizedContent;
  };
}

export interface ProductListResponse {
  products: Product[];
  total: number;
  page: number;
  limit: number;
}