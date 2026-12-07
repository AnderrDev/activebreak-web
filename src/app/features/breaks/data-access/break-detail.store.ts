import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ActiveBreak, ApiError, asApiError } from '@shared/models';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { RequestStatus, Store } from '@shared/utils/store';

interface BreakDetailState {
  activeBreak: ActiveBreak | null;
  status: RequestStatus;
  error: ApiError | null;
}

/** Detail of a break. The demo video is requested later, on the running-break page. */
@Injectable()
export class BreakDetailStore extends Store<BreakDetailState> {
  readonly #catalogApi = inject(CatalogApi);
  #generation = 0;

  readonly activeBreak = this.select((s) => s.activeBreak);
  readonly status = this.select((s) => s.status);
  readonly error = this.select((s) => s.error);
  readonly notFound = this.select((s) => s.status === 'error' && s.error?.status === 404);

  constructor() {
    super({ activeBreak: null, status: 'idle', error: null });
  }

  async load(id: number): Promise<void> {
    const generation = ++this.#generation;
    this.patch({ activeBreak: null, status: 'loading', error: null });
    try {
      const activeBreak = await firstValueFrom(this.#catalogApi.breakById(id));
      if (generation === this.#generation) this.patch({ activeBreak, status: 'success' });
    } catch (error) {
      if (generation === this.#generation) {
        this.patch({ status: 'error', error: asApiError(error) });
      }
    }
  }
}
