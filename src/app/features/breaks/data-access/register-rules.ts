import { ActivityRecordCreateRequest } from '@shared/models';

/**
 * Body of `POST /activity-history`. An incomplete break always sends 0 minutes (the API rejects
 * anything else) and `performedAt` is never sent: the server uses the current time.
 */
export function buildRegisterRequest(input: {
  userId: number;
  breakId: number;
  completed: boolean;
  actualDurationMinutes: number;
}): ActivityRecordCreateRequest {
  return {
    userId: input.userId,
    breakId: input.breakId,
    completed: input.completed,
    actualDurationMinutes: input.completed ? input.actualDurationMinutes : 0,
  };
}
