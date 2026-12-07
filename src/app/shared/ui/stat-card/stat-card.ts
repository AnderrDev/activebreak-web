import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Summary card of Inicio and Historial: label, big value and an optional hint and icon. */
@Component({
  selector: 'ab-stat-card',
  template: `
    <div class="card h-100">
      <div class="card-body d-flex align-items-start gap-3">
        @if (icon()) {
          <span class="card-icon flex-shrink-0" aria-hidden="true">
            <i [class]="'bi bi-' + icon()"></i>
          </span>
        }
        <div>
          <p class="text-body-secondary small mb-1">{{ label() }}</p>
          <p class="h3 font-heading mb-0">{{ value() }}</p>
          @if (hint()) {
            <p class="text-body-secondary small mb-0 mt-1">{{ hint() }}</p>
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>();
  /** Bootstrap Icons name listed in icons.json (e.g. `bullseye`). */
  readonly icon = input<string>();
}
