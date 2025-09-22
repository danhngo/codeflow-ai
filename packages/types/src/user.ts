export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  preferredLanguage: 'en' | 'zh';
  createdAt: Date;
  lastLoginAt?: Date;
  isActive: boolean;
}

export interface SignInRequest {
  email: string;
  password: string;
}

export interface SignUpRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  preferredLanguage: 'en' | 'zh';
}

export interface AuthResponse {
  user: User;
  token: string;
  refreshToken: string;
}