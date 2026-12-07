import { inject } from '@angular/core';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';

/**
 * Guard for the `beforeClose` input of `ab-bottom-sheet`: lets the dialog close when the form is
 * pristine and otherwise asks «¿Descartar los cambios?». Call it in an injection context.
 */
export function injectDiscardGuard(isDirty: () => boolean): () => boolean | Promise<boolean> {
  const confirm = inject(ConfirmDialog);
  return () =>
    isDirty()
      ? confirm.confirm({
          title: '¿Descartar los cambios?',
          body: 'Lo que escribiste en este formulario no se guardará.',
          confirmLabel: 'Descartar',
          cancelLabel: 'Seguir editando',
          danger: true,
          focusCancel: true,
        })
      : true;
}
