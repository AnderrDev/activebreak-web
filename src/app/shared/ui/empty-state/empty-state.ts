import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** «Lista vacía». An action button can be projected inside the tag. */
@Component({
  selector: 'ab-empty-state',
  template: `
    <div class="text-center py-5 px-3">
      <i [class]="'bi bi-' + icon() + ' display-5 text-body-secondary'" aria-hidden="true"></i>
      <h2 class="h5 mt-3">{{ title() }}</h2>
      @if (message()) {
        <p class="text-body-secondary mb-0">{{ message() }}</p>
      }
      <div class="mt-3">
        <ng-content />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyState {
  /** Bootstrap Icons name listed in icons.json. */
  readonly icon = input('search');
  readonly title = input.required<string>();
  readonly message = input<string>();
}
