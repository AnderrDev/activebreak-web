import { ChangeDetectionStrategy, Component, input, output, viewChild } from '@angular/core';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap/dropdown';

export interface RowMenuAction {
  readonly label: string;
  /** Destructive action («Eliminar»): shown in red. */
  readonly danger?: boolean;
  /** Runs when the item is chosen. `(action)` also emits it, so use whichever fits. */
  readonly handler?: () => void;
}

/**
 * Row menu «⋯» (G4): a 44 px icon button that opens a right-aligned dropdown. Replaces the small
 * buttons of list rows and cards.
 *
 * `<ab-row-menu [actions]="[{ label: 'Editar', handler: edit }, { label: 'Eliminar', danger: true, handler: remove }]" />`
 *
 * Give `label` a context when several menus share a screen (e.g. «Más acciones de Estiramiento»).
 */
@Component({
  selector: 'ab-row-menu',
  imports: [NgbDropdown, NgbDropdownToggle, NgbDropdownMenu, NgbDropdownItem],
  template: `
    <div ngbDropdown placement="bottom-end" container="body" class="d-inline-block">
      <button
        type="button"
        class="btn btn-link text-body-secondary ab-icon-btn ab-row-menu-toggle"
        [attr.aria-label]="label()"
        ngbDropdownToggle
      >
        <i class="bi bi-three-dots-vertical" aria-hidden="true"></i>
      </button>
      <div ngbDropdownMenu class="dropdown-menu-end">
        @for (item of actions(); track item.label) {
          <button
            type="button"
            ngbDropdownItem
            [class.text-danger]="item.danger"
            (click)="choose(item)"
          >
            {{ item.label }}
          </button>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RowMenu {
  readonly actions = input.required<readonly RowMenuAction[]>();
  /** Accessible name of the button. */
  readonly label = input('Más acciones');
  /** Emits the chosen action (in addition to its `handler`). */
  readonly action = output<RowMenuAction>();

  private readonly dropdown = viewChild.required(NgbDropdown);

  protected choose(item: RowMenuAction): void {
    // Close first: the action may open a sheet, and the menu (attached to body) must not stay on top.
    this.dropdown().close();
    item.handler?.();
    this.action.emit(item);
  }
}
