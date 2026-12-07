import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { loginUrl, safeReturnUrl } from '../return-url';
import { SessionStore } from '../session.store';

/** Route (inside the shell) that shows «No tienes permiso». */
export const FORBIDDEN_PATH = '/sin-permiso';

/**
 * Admin routes: without admin role → `/sin-permiso`. It is a UI convenience; the API enforces
 * the real permission (403).
 */
export const adminGuard: CanActivateFn = (_route, state) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  if (!session.isAuthenticated()) return router.parseUrl(loginUrl(safeReturnUrl(state.url)));
  return session.isAdmin() || router.parseUrl(FORBIDDEN_PATH);
};
