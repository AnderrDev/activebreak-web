import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { toApiError } from '@core/http/api-error';
import { ToastService } from '@core/feedback/toast.service';
import { ApiError, Goal, GoalStatus } from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import { GoalsApi } from './data-access/goals.api';

export type GoalFilter = GoalStatus | 'all';

interface GoalsState {
  goals: Goal[];
  filter: GoalFilter;
  status: RequestStatus;
  /** Error of loading the list. */
  error: ApiError | null;
  saving: boolean;
  /** Error of the last create / update, shown next to the form (a 409 for overlapping goals). */
  saveError: ApiError | null;
}

/** State of the weekly goals screen. The API calculates `status` and progress: always reload. */
@Injectable()
export class GoalsStore extends Store<GoalsState> {
  readonly #api = inject(GoalsApi);
  readonly #session = inject(SessionStore);
  readonly #toast = inject(ToastService);

  /** Goals that were not deleted. */
  readonly goals = this.select((s) => s.goals.filter((goal) => goal.active));
  readonly filter = this.select((s) => s.filter);
  readonly status = this.select((s) => s.status);
  readonly loading = this.select((s) => s.status === 'loading');
  readonly error = this.select((s) => s.error);
  readonly saving = this.select((s) => s.saving);
  readonly saveError = this.select((s) => s.saveError);
  readonly visibleGoals = computed(() => {
    const filter = this.filter();
    const goals = this.goals();
    return filter === 'all' ? goals : goals.filter((goal) => goal.status === filter);
  });

  constructor() {
    super({
      goals: [],
      filter: 'all',
      status: 'idle',
      error: null,
      saving: false,
      saveError: null,
    });
  }

  setFilter(filter: GoalFilter): void {
    this.patch({ filter });
  }

  clearSaveError(): void {
    this.patch({ saveError: null });
  }

  async load(): Promise<void> {
    const userId = this.#session.userId();
    if (userId === null) return;
    this.patch({ status: 'loading', error: null });
    try {
      const goals = await firstValueFrom(this.#api.listByUser(userId));
      this.patch({ goals, status: 'success' });
    } catch (error) {
      this.patch({ status: 'error', error: toApiError(error) });
    }
  }

  /** Creates a goal. Resolves `true` when it was saved. */
  async create(body: {
    targetBreaks: number;
    startDate: string;
    endDate: string;
  }): Promise<boolean> {
    const userId = this.#session.userId();
    if (userId === null) return false;
    return this.#save(() => firstValueFrom(this.#api.create({ ...body, userId })));
  }

  /** Updates a goal with the fields that changed. Resolves `true` when it was saved. */
  update(
    id: number,
    changes: { targetBreaks?: number; startDate?: string; endDate?: string },
  ): Promise<boolean> {
    return this.#save(() => firstValueFrom(this.#api.update(id, changes)));
  }

  /** Logical delete. Resolves `true` when the goal was deleted. */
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

  async #save(request: () => Promise<{ message: string }>): Promise<boolean> {
    this.patch({ saving: true, saveError: null });
    try {
      const response = await request();
      this.#toast.success(response.message);
      await this.load();
      return true;
    } catch (error) {
      this.patch({ saveError: toApiError(error) });
      return false;
    } finally {
      this.patch({ saving: false });
    }
  }
}
