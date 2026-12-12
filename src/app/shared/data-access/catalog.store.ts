import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ActiveBreak, ApiError, asApiError, BreakCategory } from '../models';
import { RequestStatus, Store } from '../utils/store';
import { CatalogApi } from './catalog.api';

interface CatalogState {
  breaks: ActiveBreak[];
  categories: BreakCategory[];
  status: RequestStatus;
  error: ApiError | null;
  /** True once a load succeeded and `invalidate()` has not been called since. */
  fresh: boolean;
}

/**
 * Root cache of the active breaks and active categories, loaded once and shared by the catalog,
 * home and admin screens. `load()` does nothing while the cache is fresh; admin mutations call
 * `invalidate()` so the next `load()` goes back to the API.
 */
@Injectable({ providedIn: 'root' })
export class CatalogStore extends Store<CatalogState> {
  readonly #api = inject(CatalogApi);
  #inflight: Promise<void> | null = null;
  /** Bumped by `invalidate()` so a request that was already running is discarded. */
  #generation = 0;

  readonly breaks = this.select((s) => s.breaks);
  readonly categories = this.select((s) => s.categories);
  readonly status = this.select((s) => s.status);
  readonly loading = this.select((s) => s.status === 'loading');
  readonly error = this.select((s) => s.error);

  constructor() {
    super({ breaks: [], categories: [], status: 'idle', error: null, fresh: false });
  }

  /** Loads breaks and categories unless they are cached. Concurrent calls share one request. */
  load(): Promise<void> {
    if (this.state().fresh) return Promise.resolve();
    if (this.#inflight) return this.#inflight;

    const generation = this.#generation;
    this.patch({ status: 'loading', error: null });
    const request = Promise.all([
      firstValueFrom(this.#api.activeBreaks()),
      firstValueFrom(this.#api.activeCategories()),
    ])
      .then(([breaks, categories]) => {
        if (generation !== this.#generation) return;
        this.patch({ breaks, categories, status: 'success', error: null, fresh: true });
      })
      .catch((error: unknown) => {
        if (generation !== this.#generation) return;
        this.patch({ status: 'error', error: asApiError(error), fresh: false });
      })
      .finally(() => {
        if (this.#inflight === request) this.#inflight = null;
      });
    this.#inflight = request;
    return request;
  }

  /** Marks the cache as stale. Current data stays visible until the next `load()` replaces it. */
  invalidate(): void {
    this.#generation += 1;
    this.#inflight = null;
    const { status } = this.state();
    this.patch({ fresh: false, status: status === 'loading' ? 'idle' : status });
  }

  /** Name of an active category, or '' when it is unknown or not loaded yet. */
  categoryName(id: number): string {
    return this.state().categories.find((category) => category.id === id)?.name ?? '';
  }

  /** Active break from the cache. Inactive breaks (history) come from `CatalogApi.allBreaks()`. */
  breakById(id: number): ActiveBreak | undefined {
    return this.state().breaks.find((item) => item.id === id);
  }
}
