import { GoalStatus } from './enums';

export interface Goal {
  id: number;
  userId: number;
  /** 1-50. */
  targetBreaks: number;
  /** 'YYYY-MM-DD'. */
  startDate: string;
  /** 'YYYY-MM-DD'. */
  endDate: string;
  /** Calculated by the server. */
  status: GoalStatus;
  active: boolean;
  /** Completed breaks inside the range (calculated). */
  completedBreaks: number;
  /** 0-100, integer (calculated). */
  progressPercentage: number;
}

export interface GoalCreateRequest {
  userId: number;
  targetBreaks: number;
  startDate: string;
  endDate: string;
}
export type GoalUpdateRequest = Partial<Omit<GoalCreateRequest, 'userId'>>;
