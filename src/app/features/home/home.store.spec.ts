import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { Clock, FixedClock } from '@core/time/clock';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActivityRecord, Goal, Reminder, ReminderDay } from '@shared/models';
import { HomeApi } from './data-access/home.api';
import { HomeStore } from './home.store';

const goal: Goal = {
  id: 1,
  userId: 3,
  targetBreaks: 10,
  startDate: '2026-11-30',
  endDate: '2026-12-06',
  status: 'in_progress',
  active: true,
  completedBreaks: 7,
  progressPercentage: 70,
};
const reminders: Reminder[] = [
  { id: 5, userId: 3, frequencyMinutes: 60, startTime: '08:00', endTime: '18:00', active: true },
  { id: 6, userId: 3, frequencyMinutes: 60, startTime: '08:00', endTime: '18:00', active: false },
];
const reminderDays: ReminderDay[] = [{ id: 50, reminderId: 5, weekday: 'saturday' }];
const history: ActivityRecord[] = [
  {
    id: 1,
    userId: 3,
    breakId: 1,
    performedAt: '2026-12-05T14:30:00.000Z',
    completed: true,
    actualDurationMinutes: 4,
  },
];

function setup() {
  const api = {
    goals: vi.fn((): Observable<Goal[]> => of([goal])),
    reminders: vi.fn(() => of(reminders)),
    reminderDays: vi.fn(() => of(reminderDays)),
    history: vi.fn(() => of(history)),
  };
  const catalog = {
    allBreaks: vi.fn(() =>
      of([
        {
          id: 1,
          name: 'Movilidad de muñecas',
          durationMinutes: 5,
          intensity: 'low' as const,
          categoryId: 1,
          active: false,
          hasVideo: false,
        },
      ]),
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      HomeStore,
      { provide: HomeApi, useValue: api },
      { provide: CatalogApi, useValue: catalog },
      { provide: SessionStore, useValue: { userId: () => 3 } },
      { provide: Clock, useValue: new FixedClock('2026-12-05T15:00:00Z') },
    ],
  });
  return { api, store: TestBed.inject(HomeStore) };
}

describe('HomeStore', () => {
  it('loads every source and derives the summary', async () => {
    const { api, store } = setup();
    await store.load();
    expect(store.status()).toBe('success');
    expect(store.currentGoal()?.id).toBe(1);
    expect(store.today()).toEqual({ records: 1, completed: 1, minutes: 4 });
    expect(store.recent()[0]).toMatchObject({ name: 'Movilidad de muñecas', when: 'Hoy 09:30' });
    // Only the active reminder asks for its days.
    expect(api.reminderDays).toHaveBeenCalledTimes(1);
    expect(api.reminderDays).toHaveBeenCalledWith(5);
    expect(store.nextReminder()?.at.toISOString()).toBe('2026-12-05T16:00:00.000Z');
  });

  it('keeps the cards that loaded when one source fails', async () => {
    const { api, store } = setup();
    api.goals.mockReturnValue(throwError(() => ({ status: 500, message: 'Falló', errors: [] })));
    await store.load();
    expect(store.status()).toBe('error');
    expect(store.error()?.message).toBe('Falló');
    expect(store.currentGoal()).toBeNull();
    expect(store.today().completed).toBe(1);
    expect(store.nextReminder()).not.toBeNull();
  });
});
