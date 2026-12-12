import { HealthLevel } from './enums';

/** Decoded JWT payload (HS256, 1 h). `iat`/`exp` are in seconds since the epoch. */
export interface AuthPayload {
  id: number;
  email: string;
  /** Role name ('user', 'admin', ...). */
  role: string;
  iat: number;
  exp: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  healthLevel: HealthLevel;
}
