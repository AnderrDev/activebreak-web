import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type LoadingVariant = 'cards' | 'list' | 'spinner';

/** Loading state: placeholder cards (catalog), placeholder list rows, or a spinner. */
@Component({
  selector: 'ab-loading',
  template: `
    <span class="visually-hidden">{{ label() }}</span>
    @switch (variant()) {
      @case ('cards') {
        <div class="row g-4" aria-hidden="true">
          @for (item of items(); track item) {
            <div class="col-md-6 col-lg-4">
              <div class="card h-100 placeholder-glow">
                <div class="ratio ratio-16x9"><div class="bg-body-secondary"></div></div>
                <div class="card-body">
                  <span class="placeholder col-4"></span>
                  <span class="placeholder col-8 mt-2"></span>
                  <span class="placeholder col-12 mt-2"></span>
                  <span class="placeholder col-6 mt-2"></span>
                </div>
              </div>
            </div>
          }
        </div>
      }
      @case ('list') {
        <ul class="list-group placeholder-glow" aria-hidden="true">
          @for (item of items(); track item) {
            <li class="list-group-item">
              <span class="placeholder col-5"></span>
              <span class="placeholder col-3 ms-3"></span>
            </li>
          }
        </ul>
      }
      @case ('spinner') {
        <div class="d-flex justify-content-center py-4" aria-hidden="true">
          <div class="spinner-border text-primary"></div>
        </div>
      }
    }
  `,
  host: { role: 'status', 'aria-live': 'polite', class: 'd-block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Loading {
  readonly variant = input<LoadingVariant>('spinner');
  /** Number of placeholder cards or rows. */
  readonly count = input(3);
  /** Text read by screen readers. */
  readonly label = input('Cargando…');

  protected readonly items = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}
