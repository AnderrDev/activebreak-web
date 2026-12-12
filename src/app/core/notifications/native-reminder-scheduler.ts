import {
  DestroyRef,
  effect,
  inject,
  Injectable,
  isDevMode,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import type { PluginListenerHandle } from '@capacitor/core';
import type { LocalNotificationsPlugin } from '@capacitor/local-notifications';
import { SessionStore } from '../auth/session.store';
import { PlatformService } from '../platform/platform.service';
import { Clock } from '../time/clock';
import { planNativeNotifications } from './native-schedule';
import { ReminderPermission, ReminderScheduler } from './reminder-scheduler';
import { RemindersFeed, ScheduledReminder } from './reminders-feed';

const CHANNEL_ID = 'reminders';
const CHANNEL_NAME = 'Recordatorios de pausas';
const NOTIFICATION_URL = '/pausas';
/** Android `IMPORTANCE_DEFAULT`: sound, shown in the shade, no pop-up over other apps. */
const IMPORTANCE_DEFAULT = 3;

/**
 * The plugin is loaded on demand so the web bundle never contains it. It is wrapped in an object
 * on purpose: Capacitor plugins are proxies that treat any property as a native method, so
 * resolving a promise with the plugin itself makes JS read `.then` and the call fails with
 * «LocalNotifications.then() is not implemented». Never return or resolve with the bare plugin.
 */
type Notifications = LocalNotificationsPlugin;
const loadPlugin = async (): Promise<{ plugin: Notifications }> => ({
  plugin: (await import('@capacitor/local-notifications')).LocalNotifications,
});

/** Failures are silent for the user, but in development they must not be invisible. */
function warn(where: string, error: unknown): void {
  if (isDevMode()) console.warn(`[NativeReminderScheduler] ${where} failed`, error);
}

function toPermission(display: string): ReminderPermission {
  if (display === 'granted' || display === 'denied') return display;
  return 'default';
}

/**
 * Android and iOS implementation (FE-27): hands the next alerts of every active reminder to the OS
 * (`@capacitor/local-notifications`), so they arrive with the app closed.
 * - Follows the session like the browser one: schedules on login, cancels everything on logout.
 * - The OS needs concrete dates, so it plans the next days (iOS keeps at most 64 pending) and replans
 *   whenever the reminders change and every time the app returns to the foreground.
 * - Tapping a notification opens `/pausas`.
 */
@Injectable()
export class NativeReminderScheduler extends ReminderScheduler {
  readonly #session = inject(SessionStore);
  readonly #feed = inject(RemindersFeed);
  readonly #clock = inject(Clock);
  readonly #router = inject(Router);
  readonly #platform = inject(PlatformService);
  readonly #permission = signal<ReminderPermission>('default');
  readonly permission = this.#permission.asReadonly();
  readonly #handles: PluginListenerHandle[] = [];
  #items: readonly ScheduledReminder[] = [];
  #destroyed = false;
  /** Android channel, created once per launch (null until the first plan needs it). */
  #channel: Promise<void> | null = null;
  /** Serializes plugin calls: a replan must not interleave with the previous one or a cancel. */
  #queue: Promise<void> = Promise.resolve();

  constructor() {
    super();
    effect(() => {
      const userId = this.#session.userId();
      untracked(() => {
        if (userId === null) this.cancelAll();
        else void this.refresh();
      });
    });
    void this.#listen();
    inject(DestroyRef).onDestroy(() => {
      this.#destroyed = true;
      for (const handle of this.#handles) void handle.remove();
    });
  }

  schedule(reminders: readonly ScheduledReminder[]): void {
    this.#items = reminders;
    this.#enqueue(() => this.#replan());
  }

  cancelAll(): void {
    this.#items = [];
    this.#enqueue(async () => {
      const { plugin: notifications } = await loadPlugin();
      const { notifications: pending } = await notifications.getPending();
      if (pending.length > 0) await notifications.cancel({ notifications: pending });
    });
  }

  async requestPermission(): Promise<ReminderPermission> {
    try {
      const { plugin: notifications } = await loadPlugin();
      let { display } = await notifications.checkPermissions();
      if (display === 'prompt' || display === 'prompt-with-rationale') {
        ({ display } = await notifications.requestPermissions());
      }
      const permission = toPermission(display);
      this.#permission.set(permission);
      return permission;
    } catch (error) {
      warn('requestPermission', error);
      return this.#permission();
    }
  }

  async refresh(): Promise<void> {
    const userId = this.#session.userId();
    if (userId === null) return;
    try {
      const items = await this.#feed.load(userId);
      // The user may have logged out (or changed) while the request was in flight.
      if (this.#session.userId() === userId) this.schedule(items);
    } catch {
      // The interceptor already reported it; keep whatever was scheduled.
    }
  }

  /** Waits for every queued plugin call (used by tests). */
  whenIdle(): Promise<void> {
    return this.#queue;
  }

  #enqueue(task: () => Promise<void>): void {
    this.#queue = this.#queue.then(task).catch((error: unknown) => {
      // The plugin is unavailable or refused (e.g. permission revoked): nothing more to do.
      warn('scheduling', error);
    });
  }

  /** Replaces the pending notifications with the plan for `#items` (skipped without permission). */
  async #replan(): Promise<void> {
    const { plugin: notifications } = await loadPlugin();
    const { display } = await notifications.checkPermissions();
    this.#permission.set(toPermission(display));
    const { notifications: pending } = await notifications.getPending();
    if (pending.length > 0) await notifications.cancel({ notifications: pending });
    if (display !== 'granted') return;

    const plan = planNativeNotifications(this.#items, this.#clock.now());
    if (plan.length === 0) return;
    await this.#ensureChannel(notifications);
    await notifications.schedule({
      notifications: plan.map(({ id, at }) => ({
        id,
        title: 'Es hora de tu pausa activa',
        body: 'Tómate unos minutos para moverte y descansar la vista.',
        channelId: CHANNEL_ID,
        schedule: { at, allowWhileIdle: true },
      })),
    });
  }

  /**
   * Notification channels exist only on Android (iOS rejects `createChannel` as unimplemented).
   * Created once; if it fails the notifications are still scheduled, on the default channel.
   */
  #ensureChannel(notifications: Notifications): Promise<void> {
    if (this.#platform.platform() !== 'android') return Promise.resolve();
    this.#channel ??= notifications
      .createChannel({
        id: CHANNEL_ID,
        name: CHANNEL_NAME,
        description: 'Avisos para que te muevas durante tu horario',
        importance: IMPORTANCE_DEFAULT,
      })
      .catch((error: unknown) => {
        this.#channel = null; // retry on the next plan
        warn('createChannel', error);
      });
    return this.#channel;
  }

  async #listen(): Promise<void> {
    try {
      const { plugin: notifications } = await loadPlugin();
      const { App } = await import('@capacitor/app');
      const handles = await Promise.all([
        notifications.addListener('localNotificationActionPerformed', () => {
          void this.#router.navigateByUrl(NOTIFICATION_URL);
        }),
        // Back in the foreground: reload the reminders and replan (iOS has few slots).
        App.addListener('appStateChange', ({ isActive }) => {
          if (isActive && this.#session.userId() !== null) void this.refresh();
        }),
      ]);
      if (this.#destroyed) for (const handle of handles) void handle.remove();
      else this.#handles.push(...handles);
    } catch (error) {
      // Without the plugins there is nothing to listen to.
      warn('listeners', error);
    }
  }
}
