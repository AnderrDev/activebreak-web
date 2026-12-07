export interface Organization {
  id: number;
  name: string;
  /** NIT with check digit: '900123456-8'. */
  taxId: string;
  sector?: string;
  active: boolean;
}

export interface OrganizationCreateRequest {
  name: string;
  taxId: string;
  sector?: string;
  active?: boolean;
}
export type OrganizationUpdateRequest = Partial<OrganizationCreateRequest>;
