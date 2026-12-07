import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NetworkStatus } from '../http/network-status';

/** Persistent «Sin conexión» banner: visible while the browser or a request reports no network. */
@Component({
  selector: 'ab-offline-notice',
  template: `
    @if (offline()) {
      <div class="container-xl pt-3">
        <div
          class="d-flex align-items-center gap-2 rounded bg-dark text-white px-3 py-2 small"
          role="status"
        >
          <i class="bi bi-exclamation-circle text-warning" aria-hidden="true"></i>
          Sin conexión. Algunos datos pueden estar desactualizados.
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfflineNotice {
  protected readonly offline = inject(NetworkStatus).offline;
}
