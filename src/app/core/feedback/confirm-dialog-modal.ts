import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import type { ConfirmOptions } from './confirm-dialog';

/** Modal content of `NgbConfirmDialog` (BS/Modal in the design). */
@Component({
  selector: 'ab-confirm-dialog-modal',
  template: `
    <div class="modal-header">
      <h2 class="modal-title h5" id="ab-confirm-title">{{ options.title }}</h2>
      <button
        type="button"
        class="btn-close"
        aria-label="Cerrar"
        (click)="activeModal.dismiss()"
      ></button>
    </div>
    <div class="modal-body">
      <p class="mb-0">{{ options.body }}</p>
    </div>
    <div class="modal-footer">
      <button
        type="button"
        class="btn btn-secondary"
        [attr.ngbAutofocus]="options.focusCancel ? '' : null"
        (click)="activeModal.dismiss()"
      >
        {{ options.cancelLabel ?? 'Cancelar' }}
      </button>
      <button
        type="button"
        class="btn"
        [class.btn-danger]="options.danger"
        [class.btn-primary]="!options.danger"
        (click)="activeModal.close(true)"
      >
        {{ options.confirmLabel }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogModal {
  readonly activeModal = inject(NgbActiveModal);
  /** Set by `NgbConfirmDialog` right after the modal opens. */
  options: ConfirmOptions = { title: '', body: '', confirmLabel: 'Aceptar' };
}
