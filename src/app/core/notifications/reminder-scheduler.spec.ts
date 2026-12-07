import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { Reminder, ReminderDay, Weekday } from '@shared/models';
import { SessionStore } from '../auth/session.store';
import { Clock, FixedClock } from '../time/clock';
import { BrowserReminderScheduler, ReminderScheduler } from './reminder-scheduler';
import { RemindersFeed, ScheduledReminder } from './reminders-feed';

// Monday 08:00 in Bogotá (UTC-5).
const MONDAY_8AM = new Date('2026-12-07T13:00:00Z');
const HOUR = 60 * 60 * 1000;

function item(
  id: number,
  weekdays: Weekday[],
  overrides: Partial<Reminder> = {},
): ScheduledReminder {
  const reminder: Reminder = {
    id,
    userId: 3,
    frequencyMinutes: 60,
    startTime: '08:00',
    endTime: '11:00',
    active: true,
    ...overrides,
  };
  const days: ReminderDay[] = weekdays.map((weekday, index) => ({
    id: id * 10 + index,
    reminderId: id,
    weekday,
  }));
  return { reminder, days };
}

describe('BrowserReminderScheduler', () => {
  let clock: FixedClock;
  let userId: WritableSignal<number | null>;
  let load: ReturnType<typeof vi.fn>;
  let notifications: { title: string; options: NotificationOptions }[];
  let requestPermission: ReturnType<typeof vi.fn>;
  let scheduler: BrowserReminderScheduler;
  let navigate: ReturnType<typeof vi.fn>;

  function stubNotification(permission: NotificationPermission): void {
    class FakeNotification {
      static permission = permission;
      static requestPermission = requestPermission;
      onclick: (() => void) | null = null;
      constructor(title: string, options: NotificationOptions) {
        notifications.push({ title, options });
        created.push(this);
      }
      close(): void {
        // Nothing to close.
      }
    }
    vi.stubGlobal('Notification', FakeNotification);
  }
  const created: { onclick: (() => void) | null }[] = [];

  /** Moves the fake clock and the fake timers together. */
  async function advance(ms: number): Promise<void> {
    clock.set(new Date(clock.now().getTime() + ms));
    await vi.advanceTimersByTimeAsync(ms);
  }

  function setup(items: ScheduledReminder[] = [], permission: NotificationPermission = 'granted') {
    notifications = [];
    created.length = 0;
    requestPermission = vi.fn().mockResolvedValue('granted');
    stubNotification(permission);
    clock = new FixedClock(MONDAY_8AM);
    userId = signal<number | null>(3);
    load = vi.fn().mockResolvedValue(items);
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionStore, useValue: { userId } },
        { provide: RemindersFeed, useValue: { load } },
        { provide: Clock, useValue: clock },
        { provide: Router, useValue: { navigateByUrl: navigate } },
        { provide: ReminderScheduler, useClass: BrowserReminderScheduler },
      ],
    });
    scheduler = TestBed.inject(ReminderScheduler) as BrowserReminderScheduler;
  }

  /** Runs the constructor's effect and lets the (fake) request resolve. */
  async function flush(): Promise<void> {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(window, 'focus').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('loads the reminders of the logged-in user and schedules the next alert', async () => {
    setup([item(1, ['monday'])]);
    await flush();
    expect(load).toHaveBeenCalledWith(3);

    await advance(HOUR - 1);
    expect(notifications).toHaveLength(0);
    await advance(1);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].title).toBe('Es hora de tu pausa activa');
    expect(notifications[0].options.tag).toBe('activebreak-reminder-1');
  });

  it('keeps alerting at every frequency step and stops at the end time', async () => {
    setup([item(1, ['monday'])]); // 08:00–11:00 every 60 min: 09:00 and 10:00 are left
    await flush();
    await advance(HOUR);
    await advance(HOUR);
    expect(notifications).toHaveLength(2);
    await advance(HOUR); // 11:00 is the end: no alert, next one is next week
    expect(notifications).toHaveLength(2);
  });

  it('does not alert on days outside the reminder', async () => {
    setup([item(1, ['tuesday'])]);
    await flush();
    await advance(HOUR * 2);
    expect(notifications).toHaveLength(0);
  });

  it('reschedules from scratch when schedule() is called again', async () => {
    setup();
    await flush();
    scheduler.schedule([item(1, ['monday'])]);
    scheduler.schedule([item(2, ['monday'], { frequencyMinutes: 30 })]);
    await advance(30 * 60 * 1000);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].options.tag).toBe('activebreak-reminder-2');
  });

  it('reschedules when the tab becomes visible again', async () => {
    setup([item(1, ['monday'])]);
    await flush();
    // The tab slept for 90 minutes: the 09:00 alert was missed (timers are throttled).
    clock.set(new Date(MONDAY_8AM.getTime() + 90 * 60 * 1000));
    document.dispatchEvent(new Event('visibilitychange'));
    await advance(30 * 60 * 1000); // 10:00 is the next one
    expect(notifications).toHaveLength(1);
  });

  it('cancels everything on logout', async () => {
    setup([item(1, ['monday'])]);
    await flush();
    userId.set(null);
    await flush();
    await advance(HOUR * 3);
    expect(notifications).toHaveLength(0);
  });

  it('ignores a response that arrives after logout', async () => {
    setup([item(1, ['monday'])]);
    let resolve!: (items: ScheduledReminder[]) => void;
    load.mockReturnValue(new Promise((done) => (resolve = done)));
    TestBed.tick();
    userId.set(null);
    resolve([item(1, ['monday'])]);
    await flush();
    await advance(HOUR);
    expect(notifications).toHaveLength(0);
  });

  it('does not show anything without permission', async () => {
    setup([item(1, ['monday'])], 'denied');
    await flush();
    await advance(HOUR);
    expect(notifications).toHaveLength(0);
  });

  it('opens /pausas when the notification is tapped', async () => {
    setup([item(1, ['monday'])]);
    await flush();
    await advance(HOUR);
    created.at(-1)?.onclick?.();
    expect(navigate).toHaveBeenCalledWith('/pausas');
  });

  it('asks for permission only once', async () => {
    setup([], 'default');
    expect(await scheduler.requestPermission()).toBe('granted');
    await scheduler.requestPermission();
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it('does not ask again when the permission was already decided', async () => {
    setup([], 'granted');
    expect(await scheduler.requestPermission()).toBe('granted');
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('reports unsupported browsers', async () => {
    setup();
    vi.stubGlobal('Notification', undefined);
    expect(await scheduler.requestPermission()).toBe('unsupported');
  });

  it('shows through the service worker when there is one', async () => {
    setup([item(1, ['monday'])]);
    const showNotification = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      ...navigator,
      serviceWorker: { getRegistration: () => Promise.resolve({ showNotification }) },
    });
    await flush();
    await advance(HOUR);
    expect(showNotification).toHaveBeenCalledOnce();
    const [, options] = showNotification.mock.calls[0] as [string, NotificationOptions];
    expect(options.data).toEqual({
      onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url: '/pausas' } },
    });
    expect(notifications).toHaveLength(0);
  });
});
