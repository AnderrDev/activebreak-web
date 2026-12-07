import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { toApiError } from '@core/http/api-error';
import { ToastService } from '@core/feedback/toast.service';
import { todayInBogota } from '@core/time/bogota-time';
import { Clock } from '@core/time/clock';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak, ActivityRecord, ApiError } from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import { HistoryApi } from './data-access/history.api';
import { computeStats, filterByRange, groupByDay, HistoryRange } from './utils/history-stats';

interface HistoryState {
  records: ActivityRecord[];
  /** Every break, inactive ones included, to name old records. */
  breaks: ActiveBreak[];
  range: HistoryRange;
  status: RequestStatus;
  error: ApiError | null;
}

/** State of the history screen. Range and statistics are calculated here, in Bogotá time. */
@Injectable()
export class HistoryStore extends Store<HistoryState> {
  readonly #api = inject(HistoryApi);
  readonly #catalog = inject(CatalogApi);
  readonly #session = inject(SessionStore);
  readonly #toast = inject(ToastService);
  readonly #clock = inject(Clock);

  readonly range = this.select((s) => s.range);
  readonly status = this.select((s) => s.status);
  readonly loading = this.select((s) => s.status === 'loading');
  readonly error = this.select((s) => s.error);
  readonly records = this.select((s) => s.records);

  /** Records of the selected range, newest first. */
  readonly visibleRecords = computed(() =>
    filterByRange(this.state().records, this.range(), todayInBogota(this.#clock.now())).sort(
      (a, b) => Date.parse(b.performedAt) - Date.parse(a.performedAt),
    ),
  );
  /** The visible records grouped by Bogotá day (HOY, AYER, …), newest day first. */
  readonly dayGroups = computed(() =>
    groupByDay(this.visibleRecords(), todayInBogota(this.#clock.now())),
  );
  readonly stats = computed(() =>
    computeStats(this.visibleRecords(), this.range(), todayInBogota(this.#clock.now())),
  );
  readonly breakNames = computed(
    () => new Map(this.state().breaks.map((item) => [item.id, item.name])),
  );

  constructor() {
    super({ records: [], breaks: [], range: '7d', status: 'idle', error: null });
  }

  setRange(range: HistoryRange): void {
    this.patch({ range });
  }

  /** Name of a break; falls back to a neutral label if it no longer exists. */
  breakName(breakId: number): string {
    return this.breakNames().get(breakId) ?? 'Pausa';
  }

  async load(): Promise<void> {
    const userId = this.#session.userId();
    if (userId === null) return;
    this.patch({ status: 'loading', error: null });
    try {
      const [records, breaks] = await Promise.all([
        firstValueFrom(this.#api.listByUser(userId)),
        firstValueFrom(this.#catalog.allBreaks()),
      ]);
      this.patch({ records, breaks, status: 'success' });
    } catch (error) {
      this.patch({ status: 'error', error: toApiError(error) });
    }
  }

  /** Physical delete; reloads because the API recalculates the goals. */
  async remove(id: number): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.#api.remove(id));
      this.#toast.success(response.message);
      await this.load();
      return true;
    } catch (error) {
      this.#toast.error(toApiError(error).message);
      return false;
    }
  }
}
