import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ActivityRecord } from '@shared/models';
import { MinutesPipe } from '@shared/pipes';
import {
  ApiAlert,
  Badge,
  EmptyState,
  FilterChips,
  Loading,
  PageHeader,
  RowMenu,
  RowMenuAction,
  Segmented,
  SegmentedOption,
  StatCard,
} from '@shared/ui';
import { HistoryStore } from '../../history.store';
import { HistoryRange } from '../../utils/history-stats';

const RANGE_HINTS: Record<HistoryRange, string> = {
  '7d': 'últimos 7 días',
  '30d': 'últimos 30 días',
  all: 'todo el historial',
};

/** Screen 15.4.9 (Figma 49-1838); mobile S12 (docs/mobile-v2.md). */
@Component({
  selector: 'ab-history-page',
  imports: [
    DatePipe,
    RouterLink,
    PageHeader,
    Segmented,
    FilterChips,
    RowMenu,
    StatCard,
    Badge,
    Loading,
    EmptyState,
    ApiAlert,
    MinutesPipe,
  ],
  templateUrl: './history-page.html',
  styleUrl: './history-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class HistoryPage {
  protected readonly store = inject(HistoryStore);
  readonly #confirm = inject(ConfirmDialog);

  protected readonly ranges: SegmentedOption<HistoryRange>[] = [
    { value: '7d', label: '7 días' },
    { value: '30d', label: '30 días' },
    { value: 'all', label: 'Todo' },
  ];

  protected readonly rangeHint = computed(() => RANGE_HINTS[this.store.range()]);
  protected readonly activeDays = computed(() => {
    const { activeDays, rangeDays } = this.store.stats();
    return rangeDays === 0 ? '0' : `${activeDays} de ${rangeDays}`;
  });

  /** Phone layout (< 576 px): shorter header and stat labels, as in the mobile design. */
  protected readonly compact = signal(false);

  constructor() {
    if (typeof matchMedia === 'function') {
      const query = matchMedia('(max-width: 575.98px)');
      const update = (): void => this.compact.set(query.matches);
      update();
      query.addEventListener('change', update);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
    }
    void this.store.load();
  }

  protected menuActions(record: ActivityRecord): RowMenuAction[] {
    return [{ label: 'Eliminar', danger: true, handler: () => void this.remove(record) }];
  }

  protected setRange(range: HistoryRange | undefined): void {
    this.store.setRange(range ?? '7d');
  }

  protected async remove(record: ActivityRecord): Promise<void> {
    const confirmed = await this.#confirm.confirm({
      title: '¿Eliminar este registro?',
      body: `Se borrará «${this.store.breakName(record.breakId)}» de tu historial y se recalcularán tus metas. Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (confirmed) await this.store.remove(record.id);
  }
}
