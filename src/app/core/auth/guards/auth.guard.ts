import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { loginUrl, safeReturnUrl } from '../return-url';
import { SessionStore } from '../session.store';

/** No valid session → `/login?returnUrl=<requested route>`. */
export const authGuard: CanActivateFn = (_route, state) =>
  inject(SessionStore).isAuthenticated() ||
  inject(Router).parseUrl(loginUrl(safeReturnUrl(state.url)));
