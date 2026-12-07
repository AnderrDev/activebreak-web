export interface BreakCategory {
  id: number;
  name: string;
  description?: string;
  active: boolean;
}

export interface BreakCategoryCreateRequest {
  name: string;
  description?: string;
  active?: boolean;
}
export type BreakCategoryUpdateRequest = Partial<BreakCategoryCreateRequest>;
