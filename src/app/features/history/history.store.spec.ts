import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { ToastService } from '@core/feedback/toast.service';
import { Clock, FixedClock } from '@core/time/clock';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak, ActivityRecord, ApiSuccess } from '@shared/models';
import { HistoryApi } from './data-access/history.api';
import { HistoryStore } from './history.store';

const record = (id: number, performedAt: string, breakId = 1): ActivityRecord => ({
  id,
  userId: 3,
  breakId,
  performedAt,
  completed: true,
  actualDurationMinutes: 5,
});
const breakOf = (id: number, name: string, active: boolean): ActiveBreak => ({
  id,
  name,
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 1,
  active,
  hasVideo: false,
});

function setup(records: ActivityRecord[]) {
  const api = {
    listByUser: vi.fn((): Observable<ActivityRecord[]> => of(records)),
    remove: vi.fn((): Observable<ApiSuccess<null>> =>
      of({ success: true, message: 'Registro eliminado correctamente', data: null }),
    ),
  };
  const catalog = {
    allBreaks: vi.fn(() => of([breakOf(1, 'Cuello', true), breakOf(2, 'Retirada', false)])),
  };
  TestBed.configureTestingModule({
    providers: [
      HistoryStore,
      { provide: HistoryApi, useValue: api },
      { provide: CatalogApi, useValue: catalog },
      { provide: SessionStore, useValue: { userId: () => 3 } },
      { provide: Clock, useValue: new FixedClock('2026-12-05T15:00:00Z') },
    ],
  });
  return { api, catalog, store: TestBed.inject(HistoryStore), toast: TestBed.inject(ToastService) };
}

describe('HistoryStore', () => {
  it('loads the history and every break (inactive ones included) for the names', async () => {
    const { store, api, catalog } = setup([record(1, '2026-12-05T14:30:00.000Z', 2)]);
    await store.load();
    expect(api.listByUser).toHaveBeenCalledWith(3);
    expect(catalog.allBreaks).toHaveBeenCalled();
    expect(store.breakName(2)).toBe('Retirada');
    expect(store.breakName(99)).toBe('Pausa');
  });

  it('defaults to 7 days, newest first, and recomputes when the range changes', async () => {
    const { store } = setup([
      record(1, '2026-12-01T15:00:00.000Z'),
      record(2, '2026-12-05T14:30:00.000Z'),
      record(3, '2026-11-20T15:00:00.000Z'),
    ]);
    await store.load();
    expect(store.range()).toBe('7d');
    expect(store.visibleRecords().map((r) => r.id)).toEqual([2, 1]);
    expect(store.stats().total).toBe(2);
    store.setRange('30d');
    expect(store.visibleRecords().map((r) => r.id)).toEqual([2, 1, 3]);
    store.setRange('all');
    expect(store.stats().total).toBe(3);
  });

  it('keeps the error when loading fails', async () => {
    const { store, api } = setup([]);
    api.listByUser.mockReturnValue(
      throwError(() => ({ status: 403, message: 'Sin permisos', errors: [] })),
    );
    await store.load();
    expect(store.status()).toBe('error');
    expect(store.error()?.status).toBe(403);
  });

  it('deletes a record, toasts the message and reloads', async () => {
    const { store, api, toast } = setup([record(1, '2026-12-05T14:30:00.000Z')]);
    await store.load();
    expect(await store.remove(1)).toBe(true);
    expect(api.remove).toHaveBeenCalledWith(1);
    expect(api.listByUser).toHaveBeenCalledTimes(2);
    expect(toast.toasts().map((t) => t.message)).toContain('Registro eliminado correctamente');
  });

  it('toasts the error when the delete fails', async () => {
    const { store, api, toast } = setup([]);
    api.remove.mockReturnValue(
      throwError(() => ({ status: 404, message: 'Registro no encontrado', errors: [] })),
    );
    expect(await store.remove(1)).toBe(false);
    expect(toast.toasts().map((t) => t.message)).toContain('Registro no encontrado');
  });
});
