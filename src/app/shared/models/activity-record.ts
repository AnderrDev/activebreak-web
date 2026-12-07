export interface ActivityRecord {
  id: number;
  userId: number;
  breakId: number;
  /** ISO 8601 UTC: '2026-12-05T15:30:00.000Z'. */
  performedAt: string;
  completed: boolean;
  actualDurationMinutes: number;
}

export interface ActivityRecordCreateRequest {
  userId: number;
  breakId: number;
  /** 'YYYY-MM-DDTHH:mm' in Colombian time, without 'Z'. Better not to send it. */
  performedAt?: string;
  completed: boolean;
  actualDurationMinutes: number;
}
