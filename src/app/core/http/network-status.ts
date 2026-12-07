import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

/**
 * Connectivity as seen by the app: it goes offline when a request fails with status 0 or the
 * browser reports `offline`, and comes back on any successful response or the `online` event.
 * While the browser itself reports `navigator.onLine === false` the app stays offline, even if a
 * response arrives: the service worker answers cached catalog requests with a 200 when there is no
 * network, and that must not hide the «Sin conexión» banner (FE-28 CA3).
 * The shell (FE-07) reads `offline` to show the banner.
 */
@Injectable({ providedIn: 'root' })
export class NetworkStatus {
  readonly #window = inject(DOCUMENT).defaultView;
  readonly #offline = signal(false);
  /** True while the app believes there is no connection. */
  readonly offline = this.#offline.asReadonly();

  constructor() {
    const win = this.#window;
    if (!win) return;
    this.#offline.set(win.navigator.onLine === false);
    win.addEventListener('offline', () => this.markOffline());
    win.addEventListener('online', () => this.markOnline());
  }

  markOffline(): void {
    this.#offline.set(true);
  }

  markOnline(): void {
    if (this.#window?.navigator.onLine === false) return;
    this.#offline.set(false);
  }
}
