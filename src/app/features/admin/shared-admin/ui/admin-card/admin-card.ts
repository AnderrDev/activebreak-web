import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RowMenu, RowMenuAction } from '@shared/ui';

/**
 * Card of an admin list on phones (< 576 px, M-20): optional initials avatar, title, projected
 * secondary lines and badges, and the «⋯» menu with the same actions as the table row.
 *
 * ```html
 * <ab-admin-card title="Ana Torres" avatar="Ana Torres" [actions]="actions" menuLabel="Acciones de Ana Torres">
 *   <p class="small text-body-secondary mb-0">ana@empresa.com</p>
 *   <div class="d-flex flex-wrap gap-1 mt-2">…badges…</div>
 * </ab-admin-card>
 * ```
 * Wrap the cards in an element with `role="list"`.
 */
@Component({
  selector: 'ab-admin-card',
  imports: [RowMenu],
  host: { role: 'listitem', class: 'd-block' },
  template: `
    <div class="ab-admin-card" [class.is-inactive]="inactive()">
      @if (initials(); as letters) {
        <span class="ab-admin-card-avatar" aria-hidden="true">{{ letters }}</span>
      }
      <div class="ab-admin-card-main">
        <p class="ab-admin-card-title">{{ title() }}</p>
        <ng-content />
      </div>
      @if (actions().length > 0) {
        <ab-row-menu [actions]="actions()" [label]="menuLabel()" />
      }
    </div>
  `,
  styles: `
    .ab-admin-card {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 0.75rem 0.5rem 0.75rem 1rem;
      background-color: var(--bs-body-bg);
      border: var(--bs-border-width) solid var(--bs-border-color);
      border-radius: 0.75rem;
    }
    .ab-admin-card.is-inactive .ab-admin-card-title {
      color: var(--bs-secondary-color);
    }
    .ab-admin-card-avatar {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 50%;
      background-color: var(--bs-primary-bg-subtle);
      color: var(--bs-primary-text-emphasis);
      font-weight: 700;
      font-size: 0.9375rem;
    }
    .ab-admin-card-main {
      flex: 1 1 auto;
      min-width: 0;
      padding-top: 0.125rem;
      overflow-wrap: anywhere;
    }
    .ab-admin-card-title {
      margin: 0;
      font-size: 1.0625rem;
      font-weight: 600;
    }
    ab-row-menu {
      flex: none;
      margin-top: -0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCard {
  readonly title = input.required<string>();
  /** Name to take the initials from; no avatar when empty. */
  readonly avatar = input('');
  readonly actions = input<readonly RowMenuAction[]>([]);
  /** Accessible name of the «⋯» button. */
  readonly menuLabel = input('Más acciones');
  /** Greys the title of inactive records. */
  readonly inactive = input(false);

  protected readonly initials = computed(() =>
    this.avatar()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join(''),
  );
}
