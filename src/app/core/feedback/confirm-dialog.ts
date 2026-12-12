import { inject, Injectable, Injector } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  body: string;
  confirmLabel: string;
  /** Defaults to «Cancelar». */
  cancelLabel?: string;
  /** Paints the confirm button as `btn-danger` (deactivate, delete, remove). */
  danger?: boolean;
  /** Puts the focus on the cancel button, so Enter keeps things as they are (destructive exits). */
  focusCancel?: boolean;
}

/** Port: asks the user to confirm an action. Resolves `true` only when they confirm. */
export abstract class ConfirmDialog {
  abstract confirm(options: ConfirmOptions): Promise<boolean>;
}

/**
 * NgbModal implementation using the `BS/Modal` design. The modal code is loaded on first use so
 * it stays out of the initial bundle.
 */
@Injectable()
export class NgbConfirmDialog extends ConfirmDialog {
  readonly #injector = inject(Injector);

  async confirm(options: ConfirmOptions): Promise<boolean> {
    const [{ NgbModal }, { ConfirmDialogModal }] = await Promise.all([
      import('@ng-bootstrap/ng-bootstrap/modal'),
      import('./confirm-dialog-modal'),
    ]);
    const ref = this.#injector.get(NgbModal).open(ConfirmDialogModal, {
      centered: true,
      ariaLabelledBy: 'ab-confirm-title',
    });
    (ref.componentInstance as InstanceType<typeof ConfirmDialogModal>).options = options;
    try {
      return (await ref.result) === true;
    } catch {
      // Dismissed with Esc, the backdrop or the close button.
      return false;
    }
  }
}
