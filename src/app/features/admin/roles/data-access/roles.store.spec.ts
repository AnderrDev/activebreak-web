import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { ApiError, Role } from '@shared/models';
import { RolesApi } from '../../shared-admin/data-access/roles.api';
import { RolesStore } from './roles.store';

const roles: Role[] = [
  { id: 1, name: 'user', active: true },
  { id: 2, name: 'admin', active: true },
];
const conflict: ApiError = {
  status: 409,
  message: 'No se puede desactivar el rol: tiene 2 usuario(s) activo(s)',
  errors: [],
};

function setup(
  overrides: Partial<Record<'create' | 'update' | 'delete', Observable<unknown>>> = {},
) {
  const api = {
    list: vi.fn(() => of(roles)),
    create: vi.fn(() => overrides.create ?? of(roles[0])),
    update: vi.fn(() => overrides.update ?? of(roles[0])),
    delete: vi.fn(() => overrides.delete ?? of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [RolesStore, { provide: RolesApi, useValue: api }],
  });
  return { api, store: TestBed.inject(RolesStore) };
}

describe('RolesStore', () => {
  it('loads the roles', async () => {
    const { store } = setup();
    await store.load();
    expect(store.status()).toBe('success');
    expect(store.roles()).toEqual(roles);
  });

  it('keeps the error when the load fails', async () => {
    const { store, api } = setup();
    api.list.mockReturnValueOnce(throwError(() => ({ status: 500, message: 'x', errors: [] })));
    await store.load();
    expect(store.status()).toBe('error');
  });

  it('creates and reloads', async () => {
    const { store, api } = setup();
    await store.load();
    expect(await store.create({ name: 'qa_lead' })).toBeNull();
    expect(api.create).toHaveBeenCalledWith({ name: 'qa_lead' });
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('updates and reloads', async () => {
    const { store, api } = setup();
    expect(await store.update(3, { description: 'Hola' })).toBeNull();
    expect(api.update).toHaveBeenCalledWith(3, { description: 'Hola' });
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('deactivates and reloads', async () => {
    const { store, api } = setup();
    expect(await store.deactivate(3)).toBeNull();
    expect(api.delete).toHaveBeenCalledWith(3);
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(store.saving()).toBe(false);
  });

  it('returns a 409 unchanged and does not reload', async () => {
    const { store, api } = setup({ delete: throwError(() => conflict) });
    expect(await store.deactivate(3)).toEqual(conflict);
    expect(api.list).not.toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });
});
