export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface OperatingHours {
  [key: string]: {
    open: string;
    close: string;
  };
}

export interface Store {
  id: string;
  name: string;
  address: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  coordinates: Coordinates;
  isActive: boolean;
  operatingHours: OperatingHours;
}

export interface StoreSearchRequest {
  address?: string;
  coordinates?: Coordinates;
  radius?: number;
}