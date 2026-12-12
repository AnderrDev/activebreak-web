import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import {
  ApiError,
  asApiError,
  Organization,
  OrganizationCreateRequest,
  OrganizationUpdateRequest,
  User,
} from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import { AdminUsersApi } from '../../shared-admin/data-access/admin-users.api';
import { OrganizationsApi } from '../../shared-admin/data-access/organizations.api';
import { countActiveUsersByOrganization } from './organization-rules';

interface OrganizationsState {
  organizations: Organization[];
  users: User[];
  status: RequestStatus;
  error: ApiError | null;
  saving: boolean;
}

/** Admin · Organizaciones, with the users needed to count the members of each one. */
@Injectable()
export class OrganizationsStore extends Store<OrganizationsState> {
  readonly #api = inject(OrganizationsApi);
  readonly #usersApi = inject(AdminUsersApi);

  readonly organizations = this.select((s) => s.organizations);
  readonly status = this.select((s) => s.status);
  readonly error = this.select((s) => s.error);
  readonly saving = this.select((s) => s.saving);
  /** Active users per organization id. */
  readonly userCounts = this.select((s) => countActiveUsersByOrganization(s.users));

  constructor() {
    super({ organizations: [], users: [], status: 'idle', error: null, saving: false });
  }

  async load(): Promise<void> {
    this.patch({ status: 'loading', error: null });
    await this.#reload();
  }

  create(body: OrganizationCreateRequest): Promise<ApiError | null> {
    return this.#mutate(() => this.#api.create(body));
  }

  update(id: number, changes: OrganizationUpdateRequest): Promise<ApiError | null> {
    return this.#mutate(() => this.#api.update(id, changes));
  }

  /** Logical delete (`DELETE /organizations/:id`). */
  deactivate(id: number): Promise<ApiError | null> {
    return this.#mutate(() => this.#api.delete(id));
  }

  /** Runs a mutation, reloads on success and returns the `ApiError` otherwise. */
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
      const [organizations, users] = await Promise.all([
        firstValueFrom(this.#api.list()),
        firstValueFrom(this.#usersApi.list()),
      ]);
      this.patch({ organizations, users, status: 'success', error: null });
    } catch (error) {
      this.patch({ status: 'error', error: asApiError(error) });
    }
  }
}
