import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { ToastService } from '@core/feedback/toast.service';
import { ApiError, ApiSuccess, Goal } from '@shared/models';
import { GoalsApi } from './data-access/goals.api';
import { GoalsStore } from './goals.store';

const goal = (id: number, overrides: Partial<Goal> = {}): Goal => ({
  id,
  userId: 3,
  targetBreaks: 10,
  startDate: '2026-12-01',
  endDate: '2026-12-07',
  status: 'in_progress',
  active: true,
  completedBreaks: 7,
  progressPercentage: 70,
  ...overrides,
});

const success = <T>(data: T, message = 'Hecho'): ApiSuccess<T> => ({
  success: true,
  message,
  data,
});
const conflict: ApiError = {
  status: 409,
  message: 'Ya tienes una meta activa entre 2026-12-01 y 2026-12-07',
  errors: [],
};

function setup(list: Goal[] = [goal(1)]) {
  const api = {
    listByUser: vi.fn((): Observable<Goal[]> => of(list)),
    create: vi.fn((): Observable<ApiSuccess<Goal>> => of(success(goal(9), 'Meta creada'))),
    update: vi.fn((): Observable<ApiSuccess<Goal>> => of(success(goal(1), 'Meta actualizada'))),
    remove: vi.fn((): Observable<ApiSuccess<null>> => of(success(null, 'Meta eliminada'))),
  };
  TestBed.configureTestingModule({
    providers: [
      GoalsStore,
      { provide: GoalsApi, useValue: api },
      { provide: SessionStore, useValue: { userId: () => 3 } },
    ],
  });
  return { api, store: TestBed.inject(GoalsStore), toast: TestBed.inject(ToastService) };
}

describe('GoalsStore', () => {
  it('loads the goals of the logged-in user and hides deleted ones', async () => {
    const { api, store } = setup([goal(1), goal(2, { active: false })]);
    await store.load();
    expect(api.listByUser).toHaveBeenCalledWith(3);
    expect(store.goals().map((g) => g.id)).toEqual([1]);
    expect(store.status()).toBe('success');
  });

  it('keeps the error when loading fails', async () => {
    const { api, store } = setup();
    api.listByUser.mockReturnValue(
      throwError(() => ({ status: 500, message: 'Falló', errors: [] }) satisfies ApiError),
    );
    await store.load();
    expect(store.status()).toBe('error');
    expect(store.error()?.message).toBe('Falló');
  });

  it('filters by status on the client', async () => {
    const { store } = setup([
      goal(1),
      goal(2, { status: 'completed' }),
      goal(3, { status: 'expired' }),
    ]);
    await store.load();
    expect(store.visibleGoals()).toHaveLength(3);
    store.setFilter('completed');
    expect(store.visibleGoals().map((g) => g.id)).toEqual([2]);
    store.setFilter('expired');
    expect(store.visibleGoals().map((g) => g.id)).toEqual([3]);
    store.setFilter('in_progress');
    expect(store.visibleGoals().map((g) => g.id)).toEqual([1]);
  });

  it('creates a goal with the user id, toasts the message and reloads', async () => {
    const { api, store, toast } = setup();
    const saved = await store.create({
      targetBreaks: 5,
      startDate: '2026-12-07',
      endDate: '2026-12-13',
    });
    expect(saved).toBe(true);
    expect(api.create).toHaveBeenCalledWith({
      userId: 3,
      targetBreaks: 5,
      startDate: '2026-12-07',
      endDate: '2026-12-13',
    });
    expect(toast.toasts().map((t) => t.message)).toContain('Meta creada');
    expect(api.listByUser).toHaveBeenCalledTimes(1);
    expect(store.saving()).toBe(false);
  });

  it('keeps the 409 of an overlapping goal for the form and does not reload', async () => {
    const { api, store } = setup();
    api.create.mockReturnValue(throwError(() => conflict));
    const saved = await store.create({
      targetBreaks: 5,
      startDate: '2026-12-01',
      endDate: '2026-12-07',
    });
    expect(saved).toBe(false);
    expect(store.saveError()).toEqual(conflict);
    expect(api.listByUser).not.toHaveBeenCalled();
    store.clearSaveError();
    expect(store.saveError()).toBeNull();
  });

  it('updates with only the changes and reloads', async () => {
    const { api, store } = setup();
    expect(await store.update(1, { targetBreaks: 12 })).toBe(true);
    expect(api.update).toHaveBeenCalledWith(1, { targetBreaks: 12 });
    expect(api.listByUser).toHaveBeenCalledTimes(1);
  });

  it('deletes and reloads the list', async () => {
    const { api, store, toast } = setup();
    expect(await store.remove(1)).toBe(true);
    expect(api.remove).toHaveBeenCalledWith(1);
    expect(api.listByUser).toHaveBeenCalledTimes(1);
    expect(toast.toasts().map((t) => t.message)).toContain('Meta eliminada');
  });

  it('shows an error toast when the delete fails', async () => {
    const { api, store, toast } = setup();
    api.remove.mockReturnValue(
      throwError(() => ({ status: 404, message: 'Meta no encontrada', errors: [] })),
    );
    expect(await store.remove(1)).toBe(false);
    expect(toast.toasts().map((t) => t.message)).toContain('Meta no encontrada');
    expect(api.listByUser).not.toHaveBeenCalled();
  });
});
