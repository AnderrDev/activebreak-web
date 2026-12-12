import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { ApiError, Organization, User } from '@shared/models';
import { AdminUsersApi } from '../../shared-admin/data-access/admin-users.api';
import { OrganizationsApi } from '../../shared-admin/data-access/organizations.api';
import { OrganizationsStore } from './organizations.store';

const orgs: Organization[] = [
  { id: 1, name: 'Acme', taxId: '900123456-8', active: true },
  { id: 2, name: 'Norte', taxId: '860007386-1', active: true },
];
const users: User[] = [
  {
    id: 1,
    name: 'A B',
    email: 'a@e.com',
    roleId: 1,
    role: 'user',
    healthLevel: 'low',
    active: true,
    organizationId: 1,
  },
  {
    id: 2,
    name: 'C D',
    email: 'c@e.com',
    roleId: 1,
    role: 'user',
    healthLevel: 'low',
    active: true,
    organizationId: 1,
  },
  {
    id: 3,
    name: 'E F',
    email: 'e@e.com',
    roleId: 1,
    role: 'user',
    healthLevel: 'low',
    active: false,
    organizationId: 2,
  },
];
const conflict: ApiError = {
  status: 409,
  message: 'No se puede desactivar la organización: tiene 2 usuario(s) activo(s)',
  errors: [],
};

function setup(
  overrides: Partial<Record<'create' | 'update' | 'delete', Observable<unknown>>> = {},
) {
  const api = {
    list: vi.fn(() => of(orgs)),
    create: vi.fn(() => overrides.create ?? of(orgs[0])),
    update: vi.fn(() => overrides.update ?? of(orgs[0])),
    delete: vi.fn(() => overrides.delete ?? of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [
      OrganizationsStore,
      { provide: OrganizationsApi, useValue: api },
      { provide: AdminUsersApi, useValue: { list: () => of(users) } },
    ],
  });
  return { api, store: TestBed.inject(OrganizationsStore) };
}

describe('OrganizationsStore', () => {
  it('loads organizations and counts their active users', async () => {
    const { store } = setup();
    await store.load();
    expect(store.status()).toBe('success');
    expect(store.organizations()).toEqual(orgs);
    expect(store.userCounts().get(1)).toBe(2);
    expect(store.userCounts().get(2)).toBeUndefined();
  });

  it('keeps the error when the load fails', async () => {
    const { store, api } = setup();
    api.list.mockReturnValueOnce(throwError(() => ({ status: 500, message: 'x', errors: [] })));
    await store.load();
    expect(store.status()).toBe('error');
  });

  it('creates and reloads', async () => {
    const { store, api } = setup();
    expect(await store.create({ name: 'Nueva', taxId: '900123456-8' })).toBeNull();
    expect(api.create).toHaveBeenCalledWith({ name: 'Nueva', taxId: '900123456-8' });
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('updates and reloads', async () => {
    const { store, api } = setup();
    expect(await store.update(1, { name: 'Acme SAS' })).toBeNull();
    expect(api.update).toHaveBeenCalledWith(1, { name: 'Acme SAS' });
  });

  it('deactivates and reloads', async () => {
    const { store, api } = setup();
    await store.load();
    expect(await store.deactivate(2)).toBeNull();
    expect(api.delete).toHaveBeenCalledWith(2);
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('returns the 409 of an organization with active users unchanged', async () => {
    const { store, api } = setup({ delete: throwError(() => conflict) });
    expect(await store.deactivate(1)).toEqual(conflict);
    expect(api.list).not.toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('returns the 409 of a repeated NIT unchanged', async () => {
    const taken: ApiError = {
      status: 409,
      message: 'Ya existe una organización con ese NIT',
      errors: [],
    };
    const { store } = setup({ create: throwError(() => taken) });
    expect(await store.create({ name: 'Otra', taxId: '900123456-8' })).toEqual(taken);
  });
});
