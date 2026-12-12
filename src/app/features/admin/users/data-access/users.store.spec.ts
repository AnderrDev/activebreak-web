import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { UsersApi } from '@core/auth/users.api';
import { ApiError, Organization, Role, User } from '@shared/models';
import { AdminUsersApi } from '../../shared-admin/data-access/admin-users.api';
import { OrganizationsApi } from '../../shared-admin/data-access/organizations.api';
import { RolesApi } from '../../shared-admin/data-access/roles.api';
import { UsersStore } from './users.store';

const user = (id: number, over: Partial<User> = {}): User => ({
  id,
  name: 'Ana Torres',
  email: `u${id}@example.com`,
  roleId: 1,
  role: 'user',
  healthLevel: 'low',
  active: true,
  ...over,
});
const roles: Role[] = [
  { id: 1, name: 'user', active: true },
  { id: 2, name: 'admin', active: true },
  { id: 3, name: 'old_role', active: false },
];
const organizations: Organization[] = [
  { id: 1, name: 'Acme', taxId: '900123456-8', active: true },
  { id: 2, name: 'Vieja', taxId: '860007386-1', active: false },
];
const conflict: ApiError = {
  status: 409,
  message: 'Debe quedar al menos un administrador activo',
  errors: [],
};

function setup(update: () => Observable<User> = () => of(user(1))) {
  let current = [user(1), user(2, { active: false })];
  const list = vi.fn(() => of(current));
  const api = { update: vi.fn(update) };
  TestBed.configureTestingModule({
    providers: [
      UsersStore,
      { provide: AdminUsersApi, useValue: { list } },
      { provide: UsersApi, useValue: api },
      { provide: RolesApi, useValue: { list: () => of(roles) } },
      { provide: OrganizationsApi, useValue: { list: () => of(organizations) } },
    ],
  });
  return {
    api,
    list,
    setUsers: (next: User[]) => (current = next),
    store: TestBed.inject(UsersStore),
  };
}

describe('UsersStore', () => {
  it('loads users, roles and organizations', async () => {
    const { store } = setup();
    await store.load();
    expect(store.status()).toBe('success');
    expect(store.users().map((u) => u.id)).toEqual([1, 2]);
    expect(store.activeRoles().map((r) => r.name)).toEqual(['user', 'admin']);
    expect(store.activeOrganizations().map((o) => o.name)).toEqual(['Acme']);
  });

  it('keeps the error when the load fails', async () => {
    const { store, list } = setup();
    list.mockReturnValueOnce(throwError(() => ({ status: 403, message: 'No', errors: [] })));
    await store.load();
    expect(store.status()).toBe('error');
    expect(store.error()?.status).toBe(403);
  });

  it('updates and reloads the list from the API', async () => {
    const { store, api, list, setUsers } = setup();
    await store.load();
    setUsers([user(1, { roleId: 2, role: 'admin' }), user(2, { active: false })]);
    const result = await store.update(1, { roleId: 2 });
    expect(result).toBeNull();
    expect(api.update).toHaveBeenCalledWith(1, { roleId: 2 });
    expect(list).toHaveBeenCalledTimes(2);
    expect(store.users()[0]?.role).toBe('admin');
    expect(store.saving()).toBe(false);
  });

  it('returns the 409 unchanged and does not reload', async () => {
    const { store, list } = setup(() => throwError(() => conflict));
    await store.load();
    expect(await store.update(1, { active: false })).toEqual(conflict);
    expect(list).toHaveBeenCalledTimes(1);
    expect(store.saving()).toBe(false);
  });
});
