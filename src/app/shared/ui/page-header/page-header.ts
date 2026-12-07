import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Header of every screen. Header actions (buttons) go inside the tag as projected content. */
@Component({
  selector: 'ab-page-header',
  template: `
    <header class="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
      <div>
        @if (eyebrow()) {
          <p class="text-primary text-uppercase fw-semibold small mb-1">{{ eyebrow() }}</p>
        }
        <h1 class="mb-1">{{ title() }}</h1>
        @if (subtitle()) {
          <p class="text-body-secondary mb-0">{{ subtitle() }}</p>
        }
      </div>
      <div class="d-flex flex-wrap gap-2">
        <ng-content />
      </div>
    </header>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly eyebrow = input<string>();
}
