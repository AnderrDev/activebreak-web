import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import {
  ApiAlert,
  Badge,
  BottomSheet,
  EmptyState,
  Loading,
  PageHeader,
  RowMenuAction,
} from '@shared/ui';
import { AdminCard } from '../../../shared-admin/ui/admin-card/admin-card';
import { countLabel } from '../../../shared-admin/util/count-label';
import { injectDiscardGuard } from '../../../shared-admin/util/discard-guard';
import { CategoryForm } from '../../components/category-form/category-form';
import { CategoryFormValue } from '../../components/category-form/category-form.rules';
import { CategoriesStore, CategoryRow } from '../../data-access/categories.store';

/** Admin · Categorías de pausa (FE-22). */
@Component({
  selector: 'ab-categories-page',
  imports: [
    NgTemplateOutlet,
    PageHeader,
    AdminCard,
    ApiAlert,
    Badge,
    BottomSheet,
    EmptyState,
    Loading,
    CategoryForm,
  ],
  templateUrl: './categories-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CategoriesPage {
  protected readonly store = inject(CategoriesStore);
  readonly #confirm = inject(ConfirmDialog);
  readonly #injector = inject(Injector);
  private readonly form = viewChild(CategoryForm);

  /** The form lives in a dialog: a bottom sheet on phones, a centered modal from 576 px up. */
  protected readonly sheetOpen = signal(false);
  protected readonly subtitle = computed(() =>
    this.store.selected()
      ? 'Los cambios se ven en el catálogo al guardar.'
      : 'Agrupa las pausas del catálogo por zona del cuerpo o tipo de ejercicio.',
  );
  /** Asks «¿Descartar los cambios?» before the dialog closes with unsaved edits. */
  protected readonly discardGuard = injectDiscardGuard(() => this.form()?.isDirty() ?? false);
  protected readonly count = computed(() =>
    countLabel(this.store.rows().length, 'categoría', 'categorías'),
  );
  /** Phone cards with the same actions as the table row. */
  protected readonly cards = computed(() =>
    this.store.rows().map((category) => ({ category, actions: this.#actionsOf(category) })),
  );

  constructor() {
    void this.store.load();
  }

  /** Selects a row (or `null` for a new one), opens the dialog and focuses its first field. */
  protected edit(id: number | null): void {
    this.store.edit(id);
    if (id === null) this.form()?.reset();
    this.sheetOpen.set(true);
    afterNextRender(() => this.form()?.focusName(), { injector: this.#injector });
  }

  /** Closes the dialog and goes back to an empty «new category» form. */
  protected closeSheet(): void {
    this.sheetOpen.set(false);
    this.store.edit(null);
    this.form()?.reset();
  }

  protected async save(value: CategoryFormValue): Promise<void> {
    const wasNew = this.store.selected() === null;
    if (await this.store.save(value)) {
      if (wasNew) this.form()?.reset();
      this.sheetOpen.set(false);
    }
  }

  #actionsOf(category: CategoryRow): RowMenuAction[] {
    return [
      { label: 'Editar', handler: () => this.edit(category.id) },
      category.active
        ? { label: 'Desactivar', danger: true, handler: () => void this.deactivate(category) }
        : { label: 'Reactivar', handler: () => void this.store.reactivate(category) },
    ];
  }

  protected async deactivate(category: CategoryRow): Promise<void> {
    const confirmed = await this.#confirm.confirm({
      title: `¿Desactivar la categoría «${category.name}»?`,
      body: 'Dejará de aparecer en los filtros del catálogo. Solo se puede desactivar si no tiene pausas activas.',
      confirmLabel: 'Desactivar',
      danger: true,
    });
    if (confirmed) await this.store.deactivate(category);
  }
}
