import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ToastService } from '@core/feedback/toast.service';
import { ReminderScheduler } from '@core/notifications/reminder-scheduler';
import type { ApiError, ApiSuccess, Reminder, ReminderDay, Weekday } from '@shared/models';
import { RemindersApi } from './reminders.api';
import { ReminderFormValue, RemindersStore } from './reminders.store';

const reminder = (id: number, overrides: Partial<Reminder> = {}): Reminder => ({
  id,
  userId: 3,
  frequencyMinutes: 60,
  startTime: '08:00',
  endTime: '17:00',
  active: true,
  ...overrides,
});
const day = (id: number, reminderId: number, weekday: Weekday): ReminderDay => ({
  id,
  reminderId,
  weekday,
});
const ok = <T>(message: string, data: T): ApiSuccess<T> => ({ success: true, message, data });
const conflict: ApiError = {
  status: 409,
  message: 'Un usuario puede tener como máximo 3 recordatorios activos',
  errors: [],
};

const formValue: ReminderFormValue = {
  frequencyMinutes: 45,
  startTime: '09:00',
  endTime: '12:00',
  weekdays: ['monday', 'wednesday'],
  active: true,
};

describe('RemindersStore', () => {
  let reminders: Reminder[];
  let days: Record<number, ReminderDay[]>;
  let api: {
    listByUser: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    deactivate: ReturnType<typeof vi.fn>;
    days: ReturnType<typeof vi.fn>;
    addDays: ReturnType<typeof vi.fn>;
    removeDay: ReturnType<typeof vi.fn>;
  };
  let scheduler: { requestPermission: ReturnType<typeof vi.fn>; refresh: ReturnType<typeof vi.fn> };
  let confirm: ReturnType<typeof vi.fn>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let store: RemindersStore;

  beforeEach(() => {
    reminders = [reminder(1), reminder(2, { active: false })];
    days = { 1: [day(11, 1, 'wednesday'), day(10, 1, 'monday')], 2: [day(20, 2, 'saturday')] };
    api = {
      listByUser: vi.fn(() => of(reminders)),
      days: vi.fn((id: number) => of(days[id] ?? [])),
      create: vi.fn((body: Partial<Reminder>) =>
        of(ok('Recordatorio creado exitosamente', reminder(9, body))),
      ),
      update: vi.fn((id: number) => of(ok('Recordatorio actualizado correctamente', reminder(id)))),
      deactivate: vi.fn(() => of(ok('Recordatorio eliminado correctamente', null))),
      addDays: vi.fn(() => of(ok('Días del recordatorio creados correctamente', []))),
      removeDay: vi.fn(() => of(ok('Día de recordatorio eliminado correctamente', null))),
    };
    scheduler = {
      requestPermission: vi.fn().mockResolvedValue('granted'),
      refresh: vi.fn().mockResolvedValue(undefined),
    };
    confirm = vi.fn().mockResolvedValue(true);
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        RemindersStore,
        { provide: RemindersApi, useValue: api },
        { provide: SessionStore, useValue: { userId: () => 3 } },
        { provide: ConfirmDialog, useValue: { confirm } },
        { provide: ReminderScheduler, useValue: scheduler },
        { provide: ToastService, useValue: toast },
      ],
    });
    store = TestBed.inject(RemindersStore);
  });

  it('loads the reminders of the user with their days sorted by week and counts the active ones', async () => {
    await store.load();
    expect(api.listByUser).toHaveBeenCalledWith(3);
    expect(store.items().map((item) => item.reminder.id)).toEqual([1, 2]);
    expect(store.items()[0].days.map((d) => d.weekday)).toEqual(['monday', 'wednesday']);
    expect(store.activeCount()).toBe(1);
    expect(store.loading()).toBe(false);
  });

  it('keeps the API error when the list cannot be loaded', async () => {
    api.listByUser.mockReturnValue(throwError(() => ({ status: 500, message: 'x', errors: [] })));
    await store.load();
    expect(store.loadError()?.status).toBe(500);
  });

  it('creates the reminder first and then its days in one bulk request', async () => {
    await store.load();
    const result = await store.save(formValue);

    expect(result).toEqual({ saved: true });
    expect(api.create).toHaveBeenCalledWith({
      userId: 3,
      frequencyMinutes: 45,
      startTime: '09:00',
      endTime: '12:00',
      active: true,
    });
    expect(api.addDays).toHaveBeenCalledWith({
      reminderId: 9,
      weekdays: ['monday', 'wednesday'],
    });
    expect(api.create.mock.invocationCallOrder[0]).toBeLessThan(
      api.addDays.mock.invocationCallOrder[0],
    );
    expect(toast.success).toHaveBeenCalledWith('Días del recordatorio creados correctamente');
    expect(scheduler.requestPermission).toHaveBeenCalledOnce();
    expect(scheduler.refresh).toHaveBeenCalled();
    // reloaded from the API after the mutation
    expect(api.listByUser).toHaveBeenCalledTimes(2);
  });

  it('on edit sends only the changed fields and leaves unchanged days alone', async () => {
    await store.load();
    const editing = store.items()[0]; // monday, wednesday; 60 min 08:00–17:00
    const result = await store.save(
      { ...formValue, frequencyMinutes: 60, startTime: '08:00', endTime: '18:00' },
      editing,
    );

    expect(result).toEqual({ saved: true });
    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).toHaveBeenCalledWith(1, { endTime: '18:00' });
    expect(api.removeDay).not.toHaveBeenCalled();
    expect(api.addDays).not.toHaveBeenCalled();
  });

  it('on edit removes the unselected days and adds the new ones without a reminder update', async () => {
    await store.load();
    const editing = store.items()[0];
    await store.save(
      {
        frequencyMinutes: 60,
        startTime: '08:00',
        endTime: '17:00',
        weekdays: ['monday', 'friday'],
        active: true,
      },
      editing,
    );

    expect(api.update).not.toHaveBeenCalled();
    expect(api.removeDay).toHaveBeenCalledWith(11);
    expect(api.addDays).toHaveBeenCalledWith({ reminderId: 1, weekdays: ['friday'] });
    expect(api.removeDay.mock.invocationCallOrder[0]).toBeLessThan(
      api.addDays.mock.invocationCallOrder[0],
    );
  });

  it('exposes the 409 of the fourth active reminder and creates no days', async () => {
    await store.load();
    api.create.mockReturnValue(throwError(() => conflict));
    const result = await store.save(formValue);

    expect(result).toEqual({ saved: false, createdId: undefined });
    expect(store.error()).toEqual(conflict);
    expect(api.addDays).not.toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('reports the created id when the days fail after the reminder was created', async () => {
    await store.load();
    api.addDays.mockReturnValue(throwError(() => ({ status: 400, message: 'x', errors: ['y'] })));
    const result = await store.save(formValue);

    expect(result).toEqual({ saved: false, createdId: 9 });
    expect(store.error()?.status).toBe(400);
  });

  it('turns a reminder on or off with a partial PUT and shows the 409 when it is the fourth', async () => {
    await store.load();
    await store.setActive(store.items()[1], true);
    expect(api.update).toHaveBeenCalledWith(2, { active: true });
    expect(store.error()).toBeNull();

    api.update.mockReturnValue(throwError(() => conflict));
    await store.setActive(store.items()[1], true);
    expect(store.error()).toEqual(conflict);
  });

  it('deactivate asks for confirmation first', async () => {
    await store.load();
    confirm.mockResolvedValueOnce(false);
    expect(await store.deactivate(store.items()[0])).toBe(false);
    expect(api.deactivate).not.toHaveBeenCalled();

    expect(await store.deactivate(store.items()[0])).toBe(true);
    expect(confirm).toHaveBeenLastCalledWith(expect.objectContaining({ danger: true }));
    expect(api.deactivate).toHaveBeenCalledWith(1);
    expect(toast.success).toHaveBeenCalledWith('Recordatorio eliminado correctamente');
    expect(scheduler.refresh).toHaveBeenCalled();
  });
});
