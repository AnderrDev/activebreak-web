import { Intensity } from './enums';

export interface ActiveBreak {
  id: number;
  name: string;
  description?: string;
  /** 1-30. */
  durationMinutes: number;
  intensity: Intensity;
  /** Only the id: the name comes from /break-categories. */
  categoryId: number;
  active: boolean;
  /** Read only: true when the break has an active video. */
  hasVideo: boolean;
}

export interface ActiveBreakCreateRequest {
  name: string;
  description?: string;
  durationMinutes: number;
  intensity: Intensity;
  categoryId: number;
  active?: boolean;
}
export type ActiveBreakUpdateRequest = Partial<ActiveBreakCreateRequest>;

/** Query filters of GET /active-breaks/active. Undefined values must not be sent. */
export interface CatalogFilters {
  categoryId?: number;
  intensity?: Intensity;
  maxDuration?: number;
}
