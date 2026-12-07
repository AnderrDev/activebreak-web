import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ActiveBreak, ApiError, asApiError, CatalogFilters } from '@shared/models';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { RequestStatus, Store } from '@shared/utils/store';

interface BreaksCatalogState {
  items: ActiveBreak[];
  status: RequestStatus;
  error: ApiError | null;
  filters: CatalogFilters;
  query: string;
}

/** Lower case without accents, so «respiracion» finds «Respiración». */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Catalog screen state. Category, intensity and max duration go to the API; the name search is
 * applied here. With no filters the shared `CatalogStore` cache is used instead of a request.
 */
@Injectable()
export class BreaksCatalogStore extends Store<BreaksCatalogState> {
  readonly #api = inject(CatalogApi);
  readonly #catalog = inject(CatalogStore);
  #generation = 0;

  readonly items = this.select((s) => s.items);
  readonly status = this.select((s) => s.status);
  readonly loading = this.select((s) => s.status === 'loading');
  readonly error = this.select((s) => s.error);
  readonly filters = this.select((s) => s.filters);
  readonly query = this.select((s) => s.query);
  /** Items that match the name search. */
  readonly visible = this.select((s) => {
    const query = normalizeText(s.query);
    return query ? s.items.filter((item) => normalizeText(item.name).includes(query)) : s.items;
  });
  readonly hasFilters = this.select(
    (s) => Object.values(s.filters).some((value) => value !== undefined) || s.query.trim() !== '',
  );

  constructor() {
    super({ items: [], status: 'idle', error: null, filters: {}, query: '' });
  }

  /** Loads the categories (cached) and the first list. */
  async init(): Promise<void> {
    await this.#load();
  }

  async setFilters(filters: Partial<CatalogFilters>): Promise<void> {
    this.patch({ filters: { ...this.state().filters, ...filters } });
    await this.#load();
  }

  setQuery(query: string): void {
    this.patch({ query });
  }

  async clearFilters(): Promise<void> {
    this.patch({ filters: {}, query: '' });
    await this.#load();
  }

  async reload(): Promise<void> {
    this.#catalog.invalidate();
    await this.#load();
  }

  async #load(): Promise<void> {
    const generation = ++this.#generation;
    const filters = this.state().filters;
    const unfiltered = Object.values(filters).every((value) => value === undefined);
    this.patch({ status: 'loading', error: null });
    try {
      let items: ActiveBreak[];
      if (unfiltered) {
        await this.#catalog.load();
        const failure = this.#catalog.error();
        if (failure) throw failure;
        items = this.#catalog.breaks();
      } else {
        // Categories for the select and names on the cards come from the shared cache.
        const [list] = await Promise.all([
          firstValueFrom(this.#api.activeBreaks(filters)),
          this.#catalog.load(),
        ]);
        items = list;
      }
      if (generation !== this.#generation) return;
      this.patch({ items, status: 'success' });
    } catch (error) {
      if (generation !== this.#generation) return;
      this.patch({ status: 'error', error: asApiError(error) });
    }
  }
}
