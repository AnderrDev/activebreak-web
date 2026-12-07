import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ApiError } from '../../models';

export type AlertVariant = 'danger' | 'warning' | 'info' | 'success';

/**
 * `BS/Alert` for an `ApiError`: lists `errors[]` when there are any, otherwise shows `message`.
 * 409 and 429 are «warning» (yellow); everything else is «danger». Pass `variant` to force one.
 */
@Component({
  selector: 'ab-api-alert',
  template: `
    <div aria-live="polite">
      @if (error(); as current) {
        <div class="alert d-flex gap-2" role="alert" [class]="'alert-' + effectiveVariant()">
          <i
            class="bi flex-shrink-0 mt-1"
            [class.bi-exclamation-triangle]="effectiveVariant() === 'warning'"
            [class.bi-exclamation-circle]="effectiveVariant() !== 'warning'"
            aria-hidden="true"
          ></i>
          @if (current.errors.length > 0) {
            <ul class="mb-0 ps-3">
              @for (message of current.errors; track $index) {
                <li>{{ message }}</li>
              }
            </ul>
          } @else {
            <span>{{ current.message }}</span>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiAlert {
  readonly error = input<ApiError | null>(null);
  readonly variant = input<AlertVariant>();

  protected readonly effectiveVariant = computed<AlertVariant>(() => {
    const forced = this.variant();
    if (forced) return forced;
    const status = this.error()?.status;
    return status === 409 || status === 429 ? 'warning' : 'danger';
  });
}
