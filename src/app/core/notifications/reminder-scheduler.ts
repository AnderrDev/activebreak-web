import { DestroyRef, effect, inject, Injectable, signal, Signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '../auth/session.store';
import { Clock } from '../time/clock';
import { nextReminderAt } from '../time/bogota-time';
import { RemindersFeed, ScheduledReminder } from './reminders-feed';

export type { ScheduledReminder } from './reminders-feed';

/** `unsupported` when the browser has no Notification API. */
export type ReminderPermission = NotificationPermission | 'unsupported';

/** Port: local notifications for the user's reminders (the API never pushes). */
export abstract class ReminderScheduler {
  /** Last known notification permission (`default` = not asked yet). */
  abstract readonly permission: Signal<ReminderPermission>;
  /** Replaces everything that was scheduled with the given active reminders. */
  abstract schedule(reminders: readonly ScheduledReminder[]): void;
  /** Cancels all pending notifications (logout). */
  abstract cancelAll(): void;
  /** Asks for notification permission (only once); call it when the user saves a reminder. */
  abstract requestPermission(): Promise<ReminderPermission>;
  /** Reloads the user's reminders from the API and reschedules them (after any change). */
  abstract refresh(): Promise<void>;
}

function currentPermission(): ReminderPermission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

/** Longest delay `setTimeout` accepts (about 24.8 days). */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
const NOTIFICATION_ICON = 'icons/icon-192x192.png';
const NOTIFICATION_URL = '/pausas';

/**
 * Notification API + service worker implementation (architecture §16.2):
 * - Follows the session: loads and schedules on login, cancels on logout.
 * - One `setTimeout` per reminder, aimed at `nextReminderAt` (Bogotá time).
 * - Reschedules when the tab becomes visible again (timers are throttled in the background).
 * - Shows the notification through the service worker (needed on phones); without one (dev) it
 *   falls back to `new Notification`. Tapping it opens `/pausas`.
 */
@Injectable()
export class BrowserReminderScheduler extends ReminderScheduler {
  readonly #session = inject(SessionStore);
  readonly #feed = inject(RemindersFeed);
  readonly #clock = inject(Clock);
  readonly #router = inject(Router);
  readonly #timers = new Map<number, ReturnType<typeof setTimeout>>();
  readonly #permission = signal<ReminderPermission>(currentPermission());
  readonly permission = this.#permission.asReadonly();
  #items: readonly ScheduledReminder[] = [];
  #permissionAsked = false;

  constructor() {
    super();
    effect(() => {
      const userId = this.#session.userId();
      untracked(() => {
        if (userId === null) this.cancelAll();
        else void this.refresh();
      });
    });

    const onVisible = (): void => {
      if (document.visibilityState === 'visible') this.schedule(this.#items);
    };
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      this.cancelAll();
    });
  }

  schedule(reminders: readonly ScheduledReminder[]): void {
    this.#clearTimers();
    this.#items = reminders;
    for (const item of reminders) this.#arm(item, this.#clock.now());
  }

  cancelAll(): void {
    this.#clearTimers();
    this.#items = [];
  }

  async requestPermission(): Promise<ReminderPermission> {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission !== 'default' || this.#permissionAsked) {
      this.#permission.set(Notification.permission);
      return Notification.permission;
    }
    this.#permissionAsked = true;
    try {
      const result = await Notification.requestPermission();
      this.#permission.set(result);
      return result;
    } catch {
      return Notification.permission;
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

  #clearTimers(): void {
    for (const timer of this.#timers.values()) clearTimeout(timer);
    this.#timers.clear();
  }

  /** Arms the timer of one reminder for its next alert strictly after `from`. */
  #arm(item: ScheduledReminder, from: Date): void {
    const target = nextReminderAt(item.reminder, item.days, from);
    if (target === null) return;
    const delay = target.getTime() - this.#clock.now().getTime();
    const timer = setTimeout(
      () => {
        if (delay > MAX_TIMEOUT_MS) {
          // Too far away for one timer: wake up halfway and aim again.
          this.#arm(item, this.#clock.now());
          return;
        }
        void this.#show(item);
        // From the alert instant (a timer can fire a hair early) so it never repeats itself.
        this.#arm(item, new Date(Math.max(this.#clock.now().getTime(), target.getTime())));
      },
      Math.min(Math.max(delay, 0), MAX_TIMEOUT_MS),
    );
    this.#timers.set(item.reminder.id, timer);
  }

  async #show(item: ScheduledReminder): Promise<void> {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const title = 'Es hora de tu pausa activa';
    const options: NotificationOptions = {
      body: 'Tómate unos minutos para moverte y descansar la vista.',
      icon: NOTIFICATION_ICON,
      badge: NOTIFICATION_ICON,
      tag: `activebreak-reminder-${item.reminder.id}`,
      // Read by the Angular service worker when the notification is tapped.
      data: {
        onActionClick: {
          default: { operation: 'navigateLastFocusedOrOpen', url: NOTIFICATION_URL },
        },
      },
    };
    try {
      // `getRegistration` resolves to undefined when there is no worker (dev), `ready` would hang.
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) {
        await registration.showNotification(title, options);
        return;
      }
      const notification = new Notification(title, options);
      notification.onclick = () => {
        window.focus();
        void this.#router.navigateByUrl(NOTIFICATION_URL);
        notification.close();
      };
    } catch {
      // Some browsers refuse `new Notification` (Android Chrome); nothing else to try.
    }
  }
}
