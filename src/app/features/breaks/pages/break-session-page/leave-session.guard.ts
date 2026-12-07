import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';

/** What the guard needs from the session page: whether leaving now loses the break. */
export interface LeaveSessionAware {
  leaveBlocked(): boolean;
}

/**
 * FE-29: while the break runs (or its registration is pending) any in-app navigation, including
 * the browser back button, asks first. Esc, the backdrop and «Seguir con la pausa» stay.
 */
export const leaveSessionGuard: CanDeactivateFn<LeaveSessionAware> = (page) => {
  if (!page.leaveBlocked()) return true;
  return inject(ConfirmDialog).confirm({
    title: '¿Salir de la pausa?',
    body: 'Si sales ahora, la pausa no se registra.',
    confirmLabel: 'Salir sin registrar',
    cancelLabel: 'Seguir con la pausa',
    danger: true,
    focusCancel: true,
  });
};
