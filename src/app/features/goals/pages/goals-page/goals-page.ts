import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { currentWeek, todayInBogota } from '@core/time/bogota-time';
import { Clock } from '@core/time/clock';
import { Goal } from '@shared/models';
import {
  ApiAlert,
  BottomSheet,
  EmptyState,
  FilterChips,
  Loading,
  Segmented,
  SegmentedOption,
} from '@shared/ui';
import { GoalCard } from '../../components/goal-card/goal-card';
import { GoalForm, GoalFormValue } from '../../components/goal-form/goal-form';
import { GoalFilter, GoalsStore } from '../../goals.store';
import { goalTitle } from '../../utils/goal-format';

/** Below this width (phones) filters are chips and the form is a bottom sheet. */
const COMPACT_QUERY = '(max-width: 575.98px)';

/** Screen 15.4.8 (Figma 49-1711, mobile 52-978). */
@Component({
  selector: 'ab-goals-page',
  imports: [BottomSheet, FilterChips, Segmented, GoalCard, GoalForm, Loading, EmptyState, ApiAlert],
  templateUrl: './goals-page.html',
  styles: `
    .min-w-0 {
      min-width: 0;
    }

    @media (max-width: 575.98px) {
      .ab-new-btn {
        min-height: 2.75rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class GoalsPage {
  protected readonly store = inject(GoalsStore);
  readonly #confirm = inject(ConfirmDialog);
  readonly #clock = inject(Clock);

  /** The form is open (new goal when `editing` is null). */
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Goal | null>(null);
  protected readonly compact = signal(false);
  /** The form sits next to the list (everywhere but phones). */
  protected readonly inlineFormOpen = computed(() => this.formOpen() && !this.compact());
  protected readonly sheetFormId = 'ab-goal-sheet-form';

  protected readonly today = computed(() => todayInBogota(this.#clock.now()));
  protected readonly defaults = computed(() => currentWeek(this.#clock.now()));

  protected readonly filters: SegmentedOption<GoalFilter>[] = [
    { value: 'all', label: 'Todas' },
    { value: 'in_progress', label: 'En curso' },
    { value: 'completed', label: 'Cumplidas' },
    { value: 'expired', label: 'Vencidas' },
  ];

  constructor() {
    void this.store.load();

    if (typeof matchMedia === 'function') {
      const query = matchMedia(COMPACT_QUERY);
      this.compact.set(query.matches);
      const onChange = (event: MediaQueryListEvent): void => this.compact.set(event.matches);
      query.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
    }
  }

  /** The sheet closed by itself (backdrop, Esc, close button). */
  protected onSheetChange(open: boolean): void {
    if (!open) this.closeForm();
  }

  protected setFilter(filter: GoalFilter | undefined): void {
    this.store.setFilter(filter ?? 'all');
  }

  protected openNew(): void {
    this.store.clearSaveError();
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(goal: Goal): void {
    this.store.clearSaveError();
    this.editing.set(goal);
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.store.clearSaveError();
    this.formOpen.set(false);
    this.editing.set(null);
  }

  protected async save(value: GoalFormValue): Promise<void> {
    const goal = this.editing();
    let saved: boolean;
    if (goal === null) {
      saved = await this.store.create(value);
    } else {
      const changes: Partial<GoalFormValue> = {};
      if (value.targetBreaks !== goal.targetBreaks) changes.targetBreaks = value.targetBreaks;
      if (value.startDate !== goal.startDate) changes.startDate = value.startDate;
      if (value.endDate !== goal.endDate) changes.endDate = value.endDate;
      // The API needs at least one field: nothing changed means nothing to send.
      if (Object.keys(changes).length === 0) {
        this.closeForm();
        return;
      }
      saved = await this.store.update(goal.id, changes);
    }
    if (saved) this.closeForm();
  }

  protected async remove(goal: Goal): Promise<void> {
    const confirmed = await this.#confirm.confirm({
      title: '¿Eliminar esta meta?',
      body: `Se eliminará la meta de ${goalTitle(goal.targetBreaks)}. Tu historial no cambia.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!confirmed) return;
    if (await this.store.remove(goal.id)) {
      if (this.editing()?.id === goal.id) this.closeForm();
    }
  }
}
