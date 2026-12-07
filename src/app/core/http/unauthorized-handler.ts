import { InjectionToken } from '@angular/core';
import { ApiError } from '@shared/models';

/**
 * Called by the error interceptor on a 401 from a protected route (not `/login`, not `POST /users`).
 * The default does nothing; SessionStore (FE-04) provides the real one (`expire()` + return URL).
 */
export type UnauthorizedHandler = (error: ApiError, url: string) => void;

export const UNAUTHORIZED_HANDLER = new InjectionToken<UnauthorizedHandler>(
  'UNAUTHORIZED_HANDLER',
  { providedIn: 'root', factory: () => () => undefined },
);
