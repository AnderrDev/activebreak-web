import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ActiveBreak, ApiError, BreakCategory } from '../models';
import { CatalogApi } from './catalog.api';
import { CatalogStore } from './catalog.store';

const breaks: ActiveBreak[] = [
  {
    id: 1,
    name: 'Cuello',
    durationMinutes: 5,
    intensity: 'low',
    categoryId: 10,
    active: true,
    hasVideo: true,
  },
  {
    id: 2,
    name: 'Piernas',
    durationMinutes: 8,
    intensity: 'high',
    categoryId: 11,
    active: true,
    hasVideo: false,
  },
];
const categories: BreakCategory[] = [
  { id: 10, name: 'Cuello', active: true },
  { id: 11, name: 'Piernas', active: true },
];

function setup(
  overrides: Partial<Record<'activeBreaks' | 'activeCategories', () => Observable<unknown>>> = {},
) {
  const api = {
    activeBreaks: vi.fn(overrides.activeBreaks ?? (() => of(breaks))),
    activeCategories: vi.fn(overrides.activeCategories ?? (() => of(categories))),
  };
  TestBed.configureTestingModule({ providers: [{ provide: CatalogApi, useValue: api }] });
  return { api, store: TestBed.inject(CatalogStore) };
}

describe('CatalogStore', () => {
  it('starts idle and empty', () => {
    const { store } = setup();
    expect(store.state().status).toBe('idle');
    expect(store.breaks()).toEqual([]);
    expect(store.categoryName(10)).toBe('');
    expect(store.breakById(1)).toBeUndefined();
  });

  it('loads active breaks and categories once', async () => {
    const { api, store } = setup();
    await store.load();
    expect(store.breaks()).toEqual(breaks);
    expect(store.categories()).toEqual(categories);
    expect(store.status()).toBe('success');
    expect(store.loading()).toBe(false);
    expect(api.activeBreaks).toHaveBeenCalledTimes(1);
    expect(api.activeCategories).toHaveBeenCalledTimes(1);
  });

  it('a second load does not call the API again', async () => {
    const { api, store } = setup();
    await store.load();
    await store.load();
    expect(api.activeBreaks).toHaveBeenCalledTimes(1);
    expect(api.activeCategories).toHaveBeenCalledTimes(1);
  });

  it('concurrent loads share a single request', async () => {
    const { api, store } = setup();
    await Promise.all([store.load(), store.load(), store.load()]);
    expect(api.activeBreaks).toHaveBeenCalledTimes(1);
  });

  it('exposes loading while the request is in flight', async () => {
    const pending = new Subject<ActiveBreak[]>();
    const { store } = setup({ activeBreaks: () => pending });
    const loaded = store.load();
    expect(store.loading()).toBe(true);
    pending.next(breaks);
    pending.complete();
    await loaded;
    expect(store.loading()).toBe(false);
  });

  it('resolves names and breaks from the cache', async () => {
    const { store } = setup();
    await store.load();
    expect(store.categoryName(11)).toBe('Piernas');
    expect(store.categoryName(99)).toBe('');
    expect(store.breakById(2)?.name).toBe('Piernas');
    expect(store.breakById(99)).toBeUndefined();
  });

  it('invalidate() makes the next load go back to the API and keeps old data meanwhile', async () => {
    const { api, store } = setup();
    await store.load();
    store.invalidate();
    expect(store.breaks()).toEqual(breaks);
    await store.load();
    expect(api.activeBreaks).toHaveBeenCalledTimes(2);
    expect(api.activeCategories).toHaveBeenCalledTimes(2);
    await store.load();
    expect(api.activeBreaks).toHaveBeenCalledTimes(2);
  });

  it('replaces the data with the fresh answer after invalidate()', async () => {
    let answer = breaks;
    const { store } = setup({ activeBreaks: () => of(answer) });
    await store.load();
    answer = [breaks[0]];
    store.invalidate();
    await store.load();
    expect(store.breaks()).toEqual([breaks[0]]);
  });

  it('discards a request that was running when invalidate() was called', async () => {
    const first = new Subject<ActiveBreak[]>();
    let calls = 0;
    const { api, store } = setup({
      activeBreaks: () => (++calls === 1 ? first : of([breaks[1]])),
    });
    const stale = store.load();
    store.invalidate();
    expect(store.status()).toBe('idle');
    const fresh = store.load();
    first.next(breaks);
    first.complete();
    await Promise.all([stale, fresh]);
    expect(api.activeBreaks).toHaveBeenCalledTimes(2);
    expect(store.breaks()).toEqual([breaks[1]]);
  });

  it('keeps the error, stays not cached and retries on the next load', async () => {
    const apiError: ApiError = { status: 500, message: 'Error interno', errors: [] };
    let fail = true;
    const { api, store } = setup({
      activeBreaks: () => (fail ? throwError(() => apiError) : of(breaks)),
    });
    await store.load();
    expect(store.status()).toBe('error');
    expect(store.error()).toEqual(apiError);
    fail = false;
    await store.load();
    expect(store.status()).toBe('success');
    expect(store.error()).toBeNull();
    expect(api.activeBreaks).toHaveBeenCalledTimes(2);
  });

  it('wraps a non ApiError failure in a generic ApiError', async () => {
    const { store } = setup({ activeBreaks: () => throwError(() => new Error('boom')) });
    await store.load();
    expect(store.error()?.status).toBe(500);
    expect(store.error()?.message).toMatch(/error inesperado/i);
  });
});
