export interface Role {
  id: number;
  /** 'user', 'admin', 'wellness_manager', ... */
  name: string;
  description?: string;
  active: boolean;
}

export interface RoleCreateRequest {
  name: string;
  description?: string;
  active?: boolean;
}
export type RoleUpdateRequest = Partial<RoleCreateRequest>;
