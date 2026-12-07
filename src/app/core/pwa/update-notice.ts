import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { PwaUpdateService } from './pwa-update.service';

/** «Hay una nueva versión» notice with an «Actualizar» button, shown while an update is ready. */
@Component({
  selector: 'ab-update-notice',
  template: `
    @if (updates.updateAvailable() && !dismissed()) {
      <div class="toast-container position-fixed top-0 start-50 translate-middle-x p-3">
        <div class="toast show" role="status">
          <div class="toast-body d-flex align-items-center gap-3">
            <i class="bi bi-info-circle text-primary" aria-hidden="true"></i>
            <span class="fw-semibold">Hay una nueva versión</span>
            <button type="button" class="btn btn-primary btn-sm" (click)="update()">
              Actualizar
            </button>
            <button
              type="button"
              class="btn-close"
              aria-label="Cerrar aviso"
              (click)="dismissed.set(true)"
            ></button>
          </div>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpdateNotice {
  protected readonly updates = inject(PwaUpdateService);
  protected readonly dismissed = signal(false);

  protected update(): void {
    void this.updates.update();
  }
}
