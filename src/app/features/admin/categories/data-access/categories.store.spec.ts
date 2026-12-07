import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ToastService } from '@core/feedback/toast.service';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { ActiveBreak, ApiError, BreakCategory } from '@shared/models';
import { CategoriesApi } from './categories.api';
import { CategoriesStore, countActiveBreaks } from './categories.store';

const make = (id: number, categoryId: number, active: boolean): ActiveBreak => ({
  id,
  name: `Pausa ${id}`,
  durationMinutes: 5,
  intensity: 'low',
  categoryId,
  active,
  hasVideo: false,
});
const breaks = [make(1, 10, true), make(2, 10, true), make(3, 10, false), make(4, 11, true)];
let categories: BreakCategory[];
const ok = <T>(data: T, message = 'Listo') => ({ success: true as const, message, data });
const conflict = (message: string): ApiError => ({ status: 409, message, errors: [] });

function setup() {
  categories = [
    { id: 10, name: 'Cuello', active: true },
    { id: 11, name: 'Piernas', active: true },
    { id: 12, name: 'Espalda', active: false },
  ];
  const catalogApi = {
    categories: vi.fn(() => of(categories)),
    allBreaks: vi.fn(() => of(breaks)),
  };
  const api = {
    create: vi.fn(() => of(ok(categories[0], 'Categoría creada exitosamente'))),
    update: vi.fn(() => of(ok(categories[0], 'Categoría actualizada correctamente'))),
    deactivate: vi.fn(() => of(ok(null, 'Categoría eliminada correctamente'))),
  };
  const catalog = { invalidate: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      CategoriesStore,
      { provide: CatalogApi, useValue: catalogApi },
      { provide: CategoriesApi, useValue: api },
      { provide: CatalogStore, useValue: catalog },
    ],
  });
  return {
    store: TestBed.inject(CategoriesStore),
    api,
    catalogApi,
    catalog,
    toast: TestBed.inject(ToastService),
  };
}

describe('CategoriesStore', () => {
  it('counts only the ACTIVE breaks of each category', () => {
    expect(countActiveBreaks(breaks).get(10)).toBe(2);
    expect(countActiveBreaks(breaks).get(11)).toBe(1);
    expect(countActiveBreaks(breaks).get(12)).toBeUndefined();
  });

  it('loads every category (inactive ones too) with its count', async () => {
    const { store } = setup();
    await store.load();
    expect(store.rows().map((row) => [row.name, row.activeBreaks])).toEqual([
      ['Cuello', 2],
      ['Piernas', 1],
      ['Espalda', 0],
    ]);
    expect(store.loading()).toBe(false);
  });

  it('keeps the error of a failed load', async () => {
    const { store, catalogApi } = setup();
    catalogApi.categories.mockReturnValue(throwError(() => conflict('Falló')));
    await store.load();
    expect(store.error()?.message).toBe('Falló');
  });

  it('create sends the body, invalidates the catalog, reloads and toasts the API message', async () => {
    const { store, api, catalog, catalogApi, toast } = setup();
    await store.load();
    const saved = await store.save({ name: 'Muñecas', description: '', active: true });
    expect(saved).toBe(true);
    expect(api.create).toHaveBeenCalledWith({ name: 'Muñecas', active: true });
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);
    expect(catalogApi.categories).toHaveBeenCalledTimes(2);
    expect(toast.toasts().at(-1)?.message).toBe('Categoría creada exitosamente');
  });

  it('update sends only the changes and goes back to create mode', async () => {
    const { store, api, catalog } = setup();
    await store.load();
    store.edit(10);
    await store.save({ name: 'Cuello alto', description: '', active: true });
    expect(api.update).toHaveBeenCalledWith(10, { name: 'Cuello alto' });
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);
    expect(store.selected()).toBeNull();
  });

  it('does not call the API when nothing changed', async () => {
    const { store, api, catalog } = setup();
    await store.load();
    store.edit(10);
    await store.save({ name: 'Cuello', description: '', active: true });
    expect(api.update).not.toHaveBeenCalled();
    expect(catalog.invalidate).not.toHaveBeenCalled();
  });

  it('keeps a 409 on create next to the form, unchanged', async () => {
    const { store, api, catalog } = setup();
    await store.load();
    const error = conflict('Ya existe una categoría con ese nombre');
    api.create.mockReturnValue(throwError(() => error));
    expect(await store.save({ name: 'cuello', description: '', active: true })).toBe(false);
    expect(store.formError()).toEqual(error);
    expect(store.saving()).toBe(false);
    expect(catalog.invalidate).not.toHaveBeenCalled();
  });

  it('deactivate calls DELETE and invalidates; a 409 is kept for the table', async () => {
    const { store, api, catalog } = setup();
    await store.load();
    await store.deactivate(categories[1]);
    expect(api.deactivate).toHaveBeenCalledWith(11);
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);

    const error = conflict('No se puede desactivar la categoría: tiene 2 pausa(s) activa(s)');
    api.deactivate.mockReturnValue(throwError(() => error));
    await store.deactivate(categories[0]);
    expect(store.actionError()).toEqual(error);
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);
  });

  it('reactivate sends active: true and invalidates', async () => {
    const { store, api, catalog } = setup();
    await store.load();
    await store.reactivate(categories[2]);
    expect(api.update).toHaveBeenCalledWith(12, { active: true });
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);
  });
});
