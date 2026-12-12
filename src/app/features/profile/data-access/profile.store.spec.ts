import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { UsersApi } from '@core/auth/users.api';
import { ApiError, User } from '@shared/models';
import { ProfileStore } from './profile.store';

const user: User = {
  id: 7,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'medium',
  active: true,
};
const conflict: ApiError = {
  status: 409,
  message: 'El correo electrónico ya está registrado',
  errors: [],
};

function setup(api: Partial<Record<'get' | 'update' | 'delete', ReturnType<typeof vi.fn>>> = {}) {
  const usersApi = {
    get: vi.fn(() => of(user)),
    update: vi.fn(() => of(user)),
    delete: vi.fn(() => of(undefined)),
    ...api,
  };
  const session = { userId: signal<number | null>(7), setUser: vi.fn(), logout: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      ProfileStore,
      { provide: UsersApi, useValue: usersApi },
      { provide: SessionStore, useValue: session },
    ],
  });
  return { usersApi, session, store: TestBed.inject(ProfileStore) };
}

describe('ProfileStore', () => {
  it('loads the logged-in user', async () => {
    const { store, usersApi } = setup();
    await store.load();
    expect(usersApi.get).toHaveBeenCalledWith(7, true);
    expect(store.user()).toEqual(user);
    expect(store.status()).toBe('success');
  });

  it('keeps the error when the load fails', async () => {
    const { store } = setup({ get: vi.fn(() => throwError(() => conflict)) });
    await store.load();
    expect(store.status()).toBe('error');
    expect(store.error()).toEqual(conflict);
  });

  it('saves the changes and refreshes the session user', async () => {
    const updated = { ...user, name: 'Ana María Torres' };
    const { store, usersApi, session } = setup({ update: vi.fn(() => of(updated)) });
    const result = await store.save({ name: 'Ana María Torres' });
    expect(result).toBeNull();
    expect(usersApi.update).toHaveBeenCalledWith(7, { name: 'Ana María Torres' });
    expect(store.user()).toEqual(updated);
    expect(session.setUser).toHaveBeenCalledWith(updated);
    expect(store.saving()).toBe(false);
  });

  it('returns the 409 of a taken email without touching the session', async () => {
    const { store, session } = setup({ update: vi.fn(() => throwError(() => conflict)) });
    await store.load();
    const result = await store.save({ email: 'otro@example.com' });
    expect(result).toEqual(conflict);
    expect(session.setUser).not.toHaveBeenCalled();
    expect(store.user()).toEqual(user);
    expect(store.saving()).toBe(false);
  });

  it('deactivates the account and logs out', async () => {
    const { store, usersApi, session } = setup();
    expect(await store.deactivate()).toBeNull();
    expect(usersApi.delete).toHaveBeenCalledWith(7);
    expect(session.logout).toHaveBeenCalled();
  });

  it('does not log out when the deactivation is rejected (last admin)', async () => {
    const error: ApiError = {
      status: 409,
      message: 'Debe quedar al menos un administrador activo',
      errors: [],
    };
    const { store, session } = setup({ delete: vi.fn(() => throwError(() => error)) });
    expect(await store.deactivate()).toEqual(error);
    expect(session.logout).not.toHaveBeenCalled();
  });
});
