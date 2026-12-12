import { DOCUMENT, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PHONE_QUERY } from '../../shared-admin/util/viewport';

/**
 * `/admin` is a phone-only landing list (S14). From 576 px up the navbar already offers every
 * section, so the hub redirects to the first one (the previous behaviour of `/admin`).
 */
export const adminHubGuard: CanActivateFn = () => {
  const view = inject(DOCUMENT).defaultView;
  const onPhone = view?.matchMedia?.(PHONE_QUERY).matches ?? false;
  return onPhone || inject(Router).parseUrl('/admin/usuarios');
};
