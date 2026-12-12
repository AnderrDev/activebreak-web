import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { Reminder, ReminderDay, Weekday } from '@shared/models';
import { SessionStore } from '../auth/session.store';
import { PlatformService } from '../platform/platform.service';
import { Clock, FixedClock } from '../time/clock';
import { NativeReminderScheduler } from './native-reminder-scheduler';
import { ReminderScheduler } from './reminder-scheduler';
import { RemindersFeed, ScheduledReminder } from './reminders-feed';

type Listener = (event: never) => void;
const mocks = vi.hoisted(() => ({
  display: 'granted' as string,
  pending: [] as { id: number }[],
  scheduled: [] as { id: number; schedule: { at: Date; allowWhileIdle: boolean } }[],
  listeners: new Map<string, Listener>(),
  channels: [] as { id: string; name: string }[],
  cancelled: [] as { id: number }[][],
  requestPermissions: vi.fn(),
  platform: 'android' as 'android' | 'ios',
  calls: [] as string[],
}));

/**
 * Like the real Capacitor proxy: any property that is not a known method is a «native method»
 * that rejects, so awaiting the plugin itself (reading `.then`) fails.
 */
function asCapacitorProxy<T extends object>(plugin: T): T {
  return new Proxy(plugin, {
    get: (target, property, receiver) =>
      property in target
        ? Reflect.get(target, property, receiver)
        : () =>
            Promise.reject(
              new Error(`"LocalNotifications.${String(property)}()" is not implemented`),
            ),
  });
}

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: asCapacitorProxy({
    checkPermissions: async () => ({ display: mocks.display }),
    requestPermissions: async () => {
      mocks.requestPermissions();
      mocks.display = 'granted';
      return { display: mocks.display };
    },
    getPending: async () => ({ notifications: mocks.pending }),
    cancel: async ({ notifications }: { notifications: { id: number }[] }) => {
      mocks.cancelled.push(notifications);
      mocks.pending = [];
    },
    createChannel: async (channel: { id: string; name: string }) => {
      mocks.calls.push('createChannel');
      // Like the real iOS plugin: channels are Android only.
      if (mocks.platform === 'ios')
        throw new Error('"LocalNotifications.createChannel()" is not implemented on ios');
      mocks.channels.push(channel);
    },
    schedule: async ({ notifications }: { notifications: (typeof mocks.scheduled)[number][] }) => {
      mocks.calls.push('schedule');
      mocks.scheduled.push(...notifications);
      mocks.pending = notifications.map(({ id }) => ({ id }));
    },
    addListener: async (name: string, fn: Listener) => {
      mocks.listeners.set(name, fn);
      return { remove: async () => mocks.listeners.delete(name) };
    },
  }),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (name: string, fn: Listener) => {
      mocks.listeners.set(name, fn);
      return { remove: async () => mocks.listeners.delete(name) };
    },
  },
}));

// Monday 07:00 in Bogotá.
const NOW = new Date('2026-12-07T07:00:00-05:00');

function item(id: number, weekdays: Weekday[]): ScheduledReminder {
  const reminder: Reminder = {
    id,
    userId: 3,
    frequencyMinutes: 60,
    startTime: '08:00',
    endTime: '10:00',
    active: true,
  };
  const days: ReminderDay[] = weekdays.map((weekday, index) => ({
    id: id * 10 + index,
    reminderId: id,
    weekday,
  }));
  return { reminder, days };
}

describe('NativeReminderScheduler', () => {
  let userId: WritableSignal<number | null>;
  let load: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;
  let scheduler: NativeReminderScheduler;

  beforeEach(() => {
    mocks.display = 'granted';
    mocks.platform = 'android';
    mocks.calls = [];
    mocks.pending = [];
    mocks.scheduled = [];
    mocks.channels = [];
    mocks.cancelled = [];
    mocks.listeners.clear();
    mocks.requestPermissions.mockReset();
    userId = signal<number | null>(null);
    load = vi.fn().mockResolvedValue([item(1, ['monday'])]);
    navigate = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionStore, useValue: { userId } },
        { provide: RemindersFeed, useValue: { load } },
        { provide: Clock, useValue: new FixedClock(NOW) },
        { provide: Router, useValue: { navigateByUrl: navigate } },
        { provide: PlatformService, useValue: { platform: () => mocks.platform } },
        { provide: ReminderScheduler, useClass: NativeReminderScheduler },
      ],
    });
    scheduler = TestBed.inject(ReminderScheduler) as NativeReminderScheduler;
    TestBed.tick();
  });

  const settle = async (): Promise<void> => {
    // Let the effect, the feed request and the plugin calls run.
    for (let i = 0; i < 5; i += 1) {
      await Promise.resolve();
      await scheduler.whenIdle();
    }
  };

  it('does nothing without a session', async () => {
    await settle();
    expect(load).not.toHaveBeenCalled();
    expect(mocks.scheduled).toEqual([]);
  });

  it('plans the next alerts on login, in the reminders channel, with exact Bogotá times', async () => {
    userId.set(3);
    TestBed.tick();
    await settle();

    expect(mocks.channels).toEqual([
      expect.objectContaining({ id: 'reminders', name: 'Recordatorios de pausas' }),
    ]);
    expect(mocks.scheduled.map((n) => n.schedule.at.toISOString())).toEqual([
      '2026-12-07T13:00:00.000Z',
      '2026-12-07T14:00:00.000Z',
    ]);
    expect(mocks.scheduled.every((n) => n.schedule.allowWhileIdle)).toBe(true);
  });

  it('on Android creates the channel once, before scheduling', async () => {
    userId.set(3);
    TestBed.tick();
    await settle();
    scheduler.schedule([item(2, ['monday'])]);
    await settle();

    expect(mocks.calls.filter((c) => c === 'createChannel')).toHaveLength(1);
    expect(mocks.calls.indexOf('createChannel')).toBeLessThan(mocks.calls.indexOf('schedule'));
  });

  it('on iOS never calls createChannel and still schedules the plan', async () => {
    mocks.platform = 'ios';
    userId.set(3);
    TestBed.tick();
    await settle();

    expect(mocks.calls).not.toContain('createChannel');
    expect(mocks.scheduled).toHaveLength(2);
  });

  it('schedules even if creating the channel fails', async () => {
    mocks.platform = 'ios';
    // Force the Android path while the plugin still rejects createChannel (optional step failing).
    vi.spyOn(TestBed.inject(PlatformService), 'platform').mockReturnValue('android');
    userId.set(3);
    TestBed.tick();
    await settle();

    expect(mocks.calls).toContain('createChannel');
    expect(mocks.scheduled).toHaveLength(2);
  });

  it('replaces the pending notifications when it replans', async () => {
    userId.set(3);
    TestBed.tick();
    await settle();
    scheduler.schedule([item(2, ['monday'])]);
    await settle();

    expect(mocks.cancelled.at(-1)?.map((n) => n.id)).toEqual([100, 101]);
    expect(mocks.pending.map((n) => n.id)).toEqual([200, 201]);
  });

  it('does not schedule without permission', async () => {
    mocks.display = 'denied';
    userId.set(3);
    TestBed.tick();
    await settle();

    expect(mocks.scheduled).toEqual([]);
    expect(scheduler.permission()).toBe('denied');
  });

  it('cancels everything on logout', async () => {
    userId.set(3);
    TestBed.tick();
    await settle();
    userId.set(null);
    TestBed.tick();
    await settle();

    expect(mocks.pending).toEqual([]);
  });

  it('asks for permission once and exposes the answer', async () => {
    mocks.display = 'prompt';
    await expect(scheduler.requestPermission()).resolves.toBe('granted');
    expect(mocks.requestPermissions).toHaveBeenCalledTimes(1);
    expect(scheduler.permission()).toBe('granted');

    await scheduler.requestPermission();
    expect(mocks.requestPermissions).toHaveBeenCalledTimes(1);
  });

  it('keeps a denied answer without asking again', async () => {
    mocks.display = 'denied';
    await expect(scheduler.requestPermission()).resolves.toBe('denied');
    expect(mocks.requestPermissions).not.toHaveBeenCalled();
  });

  it('opens /pausas when a notification is tapped', async () => {
    await vi.waitFor(() =>
      expect(mocks.listeners.has('localNotificationActionPerformed')).toBe(true),
    );
    (mocks.listeners.get('localNotificationActionPerformed') as () => void)();
    expect(navigate).toHaveBeenCalledWith('/pausas');
  });

  it('reloads and replans when the app returns to the foreground', async () => {
    userId.set(3);
    TestBed.tick();
    await settle();
    await vi.waitFor(() => expect(mocks.listeners.has('appStateChange')).toBe(true));
    load.mockClear();

    (mocks.listeners.get('appStateChange') as (e: { isActive: boolean }) => void)({
      isActive: false,
    });
    await settle();
    expect(load).not.toHaveBeenCalled();

    (mocks.listeners.get('appStateChange') as (e: { isActive: boolean }) => void)({
      isActive: true,
    });
    await settle();
    expect(load).toHaveBeenCalledWith(3);
  });
});
