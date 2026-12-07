import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { UsersApi } from '@core/auth/users.api';
import { ApiError, asApiError, Organization, Role, User, UserUpdateRequest } from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import { AdminUsersApi } from '../../shared-admin/data-access/admin-users.api';
import { OrganizationsApi } from '../../shared-admin/data-access/organizations.api';
import { RolesApi } from '../../shared-admin/data-access/roles.api';

interface UsersState {
  users: User[];
  roles: Role[];
  organizations: Organization[];
  status: RequestStatus;
  error: ApiError | null;
  saving: boolean;
}

/** Admin · Usuarios: the users with the roles and organizations needed to edit them. */
@Injectable()
export class UsersStore extends Store<UsersState> {
  readonly #usersApi = inject(AdminUsersApi);
  readonly #userApi = inject(UsersApi);
  readonly #rolesApi = inject(RolesApi);
  readonly #organizationsApi = inject(OrganizationsApi);

  readonly users = this.select((s) => s.users);
  readonly roles = this.select((s) => s.roles);
  readonly organizations = this.select((s) => s.organizations);
  readonly status = this.select((s) => s.status);
  readonly error = this.select((s) => s.error);
  readonly saving = this.select((s) => s.saving);
  /** Active roles (selector of the form). */
  readonly activeRoles = this.select((s) => s.roles.filter((role) => role.active));
  /** Active organizations (selector of the form). */
  readonly activeOrganizations = this.select((s) => s.organizations.filter((org) => org.active));

  constructor() {
    super({
      users: [],
      roles: [],
      organizations: [],
      status: 'idle',
      error: null,
      saving: false,
    });
  }

  async load(): Promise<void> {
    this.patch({ status: 'loading', error: null });
    await this.#fetch();
  }

  /** Admin changes: `roleId`, `organizationId` and `active`. Returns the `ApiError`, or null. */
  async update(id: number, changes: UserUpdateRequest): Promise<ApiError | null> {
    this.patch({ saving: true });
    try {
      await firstValueFrom(this.#userApi.update(id, changes));
    } catch (error) {
      this.patch({ saving: false });
      return asApiError(error);
    }
    // The API is the source of truth: reload the list (role name, organization, status).
    await this.#fetch();
    this.patch({ saving: false });
    return null;
  }

  async #fetch(): Promise<void> {
    try {
      const [users, roles, organizations] = await Promise.all([
        firstValueFrom(this.#usersApi.list()),
        firstValueFrom(this.#rolesApi.list()),
        firstValueFrom(this.#organizationsApi.list()),
      ]);
      this.patch({ users, roles, organizations, status: 'success', error: null });
    } catch (error) {
      this.patch({ status: 'error', error: asApiError(error) });
    }
  }
}
