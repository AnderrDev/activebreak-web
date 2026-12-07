import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak } from '@shared/models';
import { BreaksCatalogStore, normalizeText } from './breaks-catalog.store';

const all: ActiveBreak[] = [
  {
    id: 1,
    name: 'Respiración 4-7-8',
    durationMinutes: 3,
    intensity: 'low',
    categoryId: 1,
    active: true,
    hasVideo: true,
  },
  {
    id: 2,
    name: 'Estiramiento cervical',
    durationMinutes: 5,
    intensity: 'low',
    categoryId: 2,
    active: true,
    hasVideo: false,
  },
];

function setup() {
  const api = {
    activeBreaks: vi.fn((filters: object = {}) =>
      of(Object.keys(filters).length > 0 ? [all[1]] : all),
    ),
    activeCategories: vi.fn(() => of([{ id: 1, name: 'Respiración', active: true }])),
  };
  TestBed.configureTestingModule({
    providers: [BreaksCatalogStore, { provide: CatalogApi, useValue: api }],
  });
  return { api, store: TestBed.inject(BreaksCatalogStore) };
}

describe('BreaksCatalogStore', () => {
  it('shows the unfiltered list from the shared cache', async () => {
    const { api, store } = setup();
    await store.init();
    expect(store.items()).toEqual(all);
    expect(store.status()).toBe('success');
    expect(api.activeBreaks).toHaveBeenCalledTimes(1);
  });

  it('sends category, intensity and max duration to the API', async () => {
    const { api, store } = setup();
    await store.init();
    await store.setFilters({ categoryId: 2 });
    await store.setFilters({ intensity: 'low', maxDuration: 5 });
    expect(api.activeBreaks).toHaveBeenLastCalledWith({
      categoryId: 2,
      intensity: 'low',
      maxDuration: 5,
    });
    expect(store.items()).toEqual([all[1]]);
  });

  it('goes back to the cache when the filters are cleared', async () => {
    const { api, store } = setup();
    await store.init();
    await store.setFilters({ intensity: 'low' });
    await store.clearFilters();
    expect(store.items()).toEqual(all);
    expect(store.hasFilters()).toBe(false);
    expect(api.activeBreaks).toHaveBeenCalledTimes(2);
  });

  it('filters by name in the client without calling the API, ignoring case and accents', async () => {
    const { api, store } = setup();
    await store.init();
    const calls = api.activeBreaks.mock.calls.length;
    store.setQuery('RESPIRACION');
    expect(store.visible().map((item) => item.id)).toEqual([1]);
    expect(store.hasFilters()).toBe(true);
    expect(api.activeBreaks.mock.calls.length).toBe(calls);
  });

  it('normalizeText removes accents and case', () => {
    expect(normalizeText('  Estiramiento CERVICAL ')).toBe('estiramiento cervical');
    expect(normalizeText('Respiración')).toBe('respiracion');
  });
});
