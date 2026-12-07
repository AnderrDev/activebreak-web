import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgbToast, NgbToastHeader } from '@ng-bootstrap/ng-bootstrap/toast';
import { ToastService } from '../../feedback/toast.service';

/** Renders `ToastService.toasts()` (`BS/Toast`) at the bottom right, above the phone bottom nav. */
@Component({
  selector: 'ab-toast-container',
  imports: [NgbToast, NgbToastHeader],
  template: `
    <div class="toast-container position-fixed bottom-0 end-0 p-3 mb-5 mb-sm-0" aria-live="polite">
      @for (toast of toasts(); track toast.id) {
        <ngb-toast [autohide]="true" [delay]="toast.delay" (hidden)="dismiss(toast.id)">
          <ng-template ngbToastHeader>
            <i
              class="bi me-2"
              [class.bi-check-lg]="toast.kind === 'success'"
              [class.text-success]="toast.kind === 'success'"
              [class.bi-exclamation-circle]="toast.kind === 'error'"
              [class.text-danger]="toast.kind === 'error'"
              [class.bi-info-circle]="toast.kind === 'info'"
              [class.text-primary]="toast.kind === 'info'"
              aria-hidden="true"
            ></i>
            <strong class="me-auto">ActiveBreak</strong>
            <small class="text-body-secondary">ahora</small>
            <!-- ngb-toast adds its own close button when a header template is used. -->
          </ng-template>
          {{ toast.message }}
        </ngb-toast>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastContainer {
  readonly #toasts = inject(ToastService);
  protected readonly toasts = this.#toasts.toasts;

  protected dismiss(id: number): void {
    this.#toasts.dismiss(id);
  }
}
