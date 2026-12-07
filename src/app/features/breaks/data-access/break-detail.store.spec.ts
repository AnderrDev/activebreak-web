import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BreakVideoApi } from '@shared/data-access/break-video.api';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak } from '@shared/models';
import { BreakDetailStore } from './break-detail.store';

const item: ActiveBreak = {
  id: 1,
  name: 'Cuello',
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 1,
  active: true,
  hasVideo: true,
};

function setup() {
  const catalogApi = { breakById: vi.fn(() => of(item)) };
  const videoApi = { get: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      BreakDetailStore,
      { provide: CatalogApi, useValue: catalogApi },
      { provide: BreakVideoApi, useValue: videoApi },
    ],
  });
  return { store: TestBed.inject(BreakDetailStore), catalogApi, videoApi };
}

describe('BreakDetailStore', () => {
  it('loads the break and never requests its video (it plays on the running-break page)', async () => {
    const { store, videoApi } = setup();
    await store.load(1);
    expect(store.activeBreak()).toEqual(item);
    expect(store.status()).toBe('success');
    expect(videoApi.get).not.toHaveBeenCalled();
  });

  it('marks a missing break as not found', async () => {
    const { store, catalogApi } = setup();
    catalogApi.breakById.mockReturnValueOnce(
      throwError(() => ({ status: 404, message: 'x', errors: [] })),
    );
    await store.load(99);
    expect(store.notFound()).toBe(true);
    expect(store.activeBreak()).toBeNull();
  });

  it('keeps other failures as an error that is not a 404', async () => {
    const { store, catalogApi } = setup();
    catalogApi.breakById.mockReturnValueOnce(
      throwError(() => ({ status: 500, message: 'x', errors: [] })),
    );
    await store.load(1);
    expect(store.status()).toBe('error');
    expect(store.notFound()).toBe(false);
  });
});
