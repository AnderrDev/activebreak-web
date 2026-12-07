import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiError, asApiError, Role, RoleCreateRequest, RoleUpdateRequest } from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import { RolesApi } from '../../shared-admin/data-access/roles.api';

interface RolesState {
  roles: Role[];
  status: RequestStatus;
  error: ApiError | null;
  saving: boolean;
}

/** Admin · Roles. */
@Injectable()
export class RolesStore extends Store<RolesState> {
  readonly #api = inject(RolesApi);

  readonly roles = this.select((s) => s.roles);
  readonly status = this.select((s) => s.status);
  readonly error = this.select((s) => s.error);
  readonly saving = this.select((s) => s.saving);

  constructor() {
    super({ roles: [], status: 'idle', error: null, saving: false });
  }

  async load(): Promise<void> {
    this.patch({ status: 'loading', error: null });
    await this.#reload();
  }

  create(body: RoleCreateRequest): Promise<ApiError | null> {
    return this.#mutate(() => this.#api.create(body));
  }

  update(id: number, changes: RoleUpdateRequest): Promise<ApiError | null> {
    return this.#mutate(() => this.#api.update(id, changes));
  }

  /** Logical delete (`DELETE /roles/:id`). */
  deactivate(id: number): Promise<ApiError | null> {
    return this.#mutate(() => this.#api.delete(id));
  }

  /** Runs a mutation, reloads the list on success and returns the `ApiError` otherwise. */
  async #mutate(request: () => Observable<unknown>): Promise<ApiError | null> {
    this.patch({ saving: true });
    try {
      await firstValueFrom(request(), { defaultValue: undefined });
    } catch (error) {
      this.patch({ saving: false });
      return asApiError(error);
    }
    await this.#reload();
    this.patch({ saving: false });
    return null;
  }

  async #reload(): Promise<void> {
    try {
      const roles = await firstValueFrom(this.#api.list());
      this.patch({ roles, status: 'success', error: null });
    } catch (error) {
      this.patch({ status: 'error', error: asApiError(error) });
    }
  }
}
