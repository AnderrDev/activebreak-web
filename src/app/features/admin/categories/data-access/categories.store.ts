import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { ToastService } from '@core/feedback/toast.service';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak, ApiError, ApiSuccess, asApiError, BreakCategory } from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import {
  categoryChanges,
  CategoryFormValue,
  toCreateRequest,
} from '../components/category-form/category-form.rules';
import { CategoriesApi } from './categories.api';

interface CategoriesState {
  categories: BreakCategory[];
  /** Every break (inactive ones included): only the active ones are counted per category. */
  breaks: ActiveBreak[];
  status: RequestStatus;
  /** Error of the initial load. */
  error: ApiError | null;
  /** Category being edited; null = the form creates a new one. */
  selectedId: number | null;
  saving: boolean;
  /** Error of the form submit (shown next to the form). */
  formError: ApiError | null;
  /** Error of a row action: deactivate or reactivate (shown above the table). */
  actionError: ApiError | null;
}

export interface CategoryRow extends BreakCategory {
  activeBreaks: number;
}

@Injectable()
export class CategoriesStore extends Store<CategoriesState> {
  readonly #catalogApi = inject(CatalogApi);
  readonly #api = inject(CategoriesApi);
  readonly #catalog = inject(CatalogStore);
  readonly #toast = inject(ToastService);

  readonly categories = this.select((s) => s.categories);
  readonly loading = this.select((s) => s.status === 'loading');
  readonly status = this.select((s) => s.status);
  readonly error = this.select((s) => s.error);
  readonly saving = this.select((s) => s.saving);
  readonly formError = this.select((s) => s.formError);
  readonly actionError = this.select((s) => s.actionError);
  readonly selected = this.select(
    (s) => s.categories.find((category) => category.id === s.selectedId) ?? null,
  );

  /** Categories with the number of ACTIVE breaks each one has, counted here (no endpoint for it). */
  readonly rows = computed<CategoryRow[]>(() => {
    const counts = countActiveBreaks(this.state().breaks);
    return this.categories().map((category) => ({
      ...category,
      activeBreaks: counts.get(category.id) ?? 0,
    }));
  });

  constructor() {
    super({
      categories: [],
      breaks: [],
      status: 'idle',
      error: null,
      selectedId: null,
      saving: false,
      formError: null,
      actionError: null,
    });
  }

  async load(): Promise<void> {
    this.patch({ status: 'loading', error: null });
    await this.#fetch();
  }

  /** Edit a category, or pass null to go back to creating a new one. */
  edit(id: number | null): void {
    this.patch({ selectedId: id, formError: null, actionError: null });
  }

  /** Creates or updates (depending on the selection). Resolves true when the API accepted it. */
  async save(value: CategoryFormValue): Promise<boolean> {
    const current = this.selected();
    this.patch({ saving: true, formError: null, actionError: null });
    try {
      if (current) {
        const changes = categoryChanges(current, value);
        if (Object.keys(changes).length === 0) {
          this.#toast.info('No hay cambios que guardar.');
          this.patch({ selectedId: null });
          return true;
        }
        await this.#send(this.#api.update(current.id, changes));
      } else {
        await this.#send(this.#api.create(toCreateRequest(value)));
      }
      this.patch({ selectedId: null });
      return true;
    } catch (error) {
      this.patch({ formError: asApiError(error) });
      return false;
    } finally {
      this.patch({ saving: false });
    }
  }

  async deactivate(category: BreakCategory): Promise<void> {
    this.patch({ actionError: null });
    try {
      await this.#send(this.#api.deactivate(category.id));
      if (this.state().selectedId === category.id) this.patch({ selectedId: null });
    } catch (error) {
      this.patch({ actionError: asApiError(error) });
    }
  }

  async reactivate(category: BreakCategory): Promise<void> {
    this.patch({ actionError: null });
    try {
      await this.#send(this.#api.update(category.id, { active: true }));
    } catch (error) {
      this.patch({ actionError: asApiError(error) });
    }
  }

  /** Runs a mutation, then refreshes the shared catalog cache and this list from the API. */
  async #send(request: Observable<ApiSuccess<unknown>>): Promise<void> {
    const response = await firstValueFrom(request);
    this.#toast.success(response.message);
    this.#catalog.invalidate();
    await this.#fetch();
  }

  async #fetch(): Promise<void> {
    try {
      const [categories, breaks] = await Promise.all([
        firstValueFrom(this.#catalogApi.categories()),
        firstValueFrom(this.#catalogApi.allBreaks()),
      ]);
      this.patch({ categories, breaks, status: 'success', error: null });
    } catch (error) {
      this.patch({ status: 'error', error: asApiError(error) });
    }
  }
}

/** Number of active breaks per `categoryId`. */
export function countActiveBreaks(breaks: readonly ActiveBreak[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const item of breaks) {
    if (item.active) counts.set(item.categoryId, (counts.get(item.categoryId) ?? 0) + 1);
  }
  return counts;
}
