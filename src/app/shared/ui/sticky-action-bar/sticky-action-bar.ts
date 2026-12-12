import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Sticky action bar (G7): a fixed container for the main action of a long screen («Empezar
 * pausa», «Guardar cambios»). Content is projected, usually one `.btn.btn-primary.w-100`.
 *
 * - On phones it sits above the bottom nav; with `[withNav]="false"` (immersive routes, which hide
 *   the nav) it sits at the bottom edge. Both respect the safe areas.
 * - The tag also takes its own height in the page flow, so the content is never hidden behind the
 *   bar: place it as the last child of the page.
 *
 * `<ab-sticky-action-bar><button class="btn btn-primary w-100">Empezar pausa · 5 min</button></ab-sticky-action-bar>`
 */
@Component({
  selector: 'ab-sticky-action-bar',
  template: `
    <div class="ab-action-bar-spacer" aria-hidden="true"></div>
    <div
      class="ab-action-bar"
      [class.ab-action-bar-nav]="withNav()"
      role="region"
      [attr.aria-label]="ariaLabel()"
    >
      <div class="container-xl">
        <ng-content />
      </div>
    </div>
  `,
  host: { class: 'd-block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StickyActionBar {
  /** True when the bottom nav is visible below the bar (phones, non-immersive routes). */
  readonly withNav = input(true);
  readonly ariaLabel = input('Acciones');
}
