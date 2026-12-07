import { HealthLevel } from './enums';

/** Never includes the password. */
export interface User {
  id: number;
  name: string;
  /** Always lowercase. */
  email: string;
  roleId: number;
  /** Role name ('user', 'admin', ...), read only. */
  role: string;
  healthLevel: HealthLevel;
  active: boolean;
  /** Absent when the user has no organization. */
  organizationId?: number;
}

export interface UserUpdateRequest {
  name?: string;
  email?: string;
  password?: string;
  healthLevel?: HealthLevel;
  // The next three are admin only.
  roleId?: number;
  active?: boolean;
  organizationId?: number;
}
