import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from '../session.store';

/** For `/login` and `/registro`: with a session there is nothing to do there → `/inicio`. */
export const guestGuard: CanActivateFn = () =>
  inject(SessionStore).isAuthenticated() ? inject(Router).parseUrl('/inicio') : true;
