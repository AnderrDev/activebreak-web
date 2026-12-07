import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { UsersApi } from '@core/auth/users.api';
import { ApiError, asApiError, User, UserUpdateRequest } from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';

interface ProfileState {
  user: User | null;
  status: RequestStatus;
  error: ApiError | null;
  saving: boolean;
}

/** State of «Mi perfil»: the logged-in user (`GET /users/:id`), its update and its deactivation. */
@Injectable()
export class ProfileStore extends Store<ProfileState> {
  readonly #api = inject(UsersApi);
  readonly #session = inject(SessionStore);

  readonly user = this.select((s) => s.user);
  readonly status = this.select((s) => s.status);
  readonly error = this.select((s) => s.error);
  readonly saving = this.select((s) => s.saving);

  constructor() {
    super({ user: null, status: 'idle', error: null, saving: false });
  }

  async load(): Promise<void> {
    const id = this.#session.userId();
    if (id === null) return;
    this.patch({ status: 'loading', error: null });
    try {
      const user = await firstValueFrom(this.#api.get(id, true));
      this.patch({ user, status: 'success' });
    } catch (error) {
      this.patch({ status: 'error', error: asApiError(error) });
    }
  }

  /** Sends the changed fields. Returns the `ApiError`, or null when it was saved. */
  async save(changes: UserUpdateRequest): Promise<ApiError | null> {
    const id = this.#session.userId();
    if (id === null) return null;
    this.patch({ saving: true });
    try {
      const user = await firstValueFrom(this.#api.update(id, changes));
      this.patch({ user, saving: false });
      this.#session.setUser(user);
      return null;
    } catch (error) {
      this.patch({ saving: false });
      return asApiError(error);
    }
  }

  /** Deactivates the account (logical delete) and ends the session. Returns the `ApiError`, if any. */
  async deactivate(): Promise<ApiError | null> {
    const id = this.#session.userId();
    if (id === null) return null;
    this.patch({ saving: true });
    try {
      await firstValueFrom(this.#api.delete(id));
    } catch (error) {
      this.patch({ saving: false });
      return asApiError(error);
    }
    this.patch({ saving: false });
    this.#session.logout();
    return null;
  }
}
