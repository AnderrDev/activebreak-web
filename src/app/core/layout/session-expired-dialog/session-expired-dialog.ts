import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap/modal';

/**
 * «Tu sesión terminó» (BS/Modal in the design). Opened by `SessionStore.expire()`, which has
 * already cleared the session; «Iniciar sesión» goes to `/login` keeping the route to come back to.
 */
@Component({
  selector: 'ab-session-expired-dialog',
  template: `
    <div class="modal-header">
      <h2 class="modal-title h5" id="ab-session-expired-title">Tu sesión terminó</h2>
      <button
        type="button"
        class="btn-close"
        aria-label="Cerrar"
        (click)="activeModal.dismiss()"
      ></button>
    </div>
    <div class="modal-body">
      <p class="mb-0">
        Por seguridad la sesión dura 1 hora. Vuelve a iniciar sesión para continuar donde ibas.
      </p>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" (click)="activeModal.dismiss()">
        Cerrar
      </button>
      <button type="button" class="btn btn-primary" (click)="signIn()">Iniciar sesión</button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionExpiredDialog {
  readonly activeModal = inject(NgbActiveModal);
  readonly #router = inject(Router);
  /** Route to come back to after logging in; set right after the modal opens. */
  returnUrl: string | null = null;

  signIn(): void {
    this.activeModal.close();
    void this.#router.navigate(['/login'], {
      queryParams: this.returnUrl ? { returnUrl: this.returnUrl } : {},
    });
  }
}
