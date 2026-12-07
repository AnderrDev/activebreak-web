import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { APP_PLUGIN } from './native-plugins';
import { PlatformService } from './platform.service';

/**
 * Tells the app when the native shell comes back to the foreground (`appStateChange`), the
 * equivalent of a tab becoming visible again in the browser.
 * - `resumed` emits for whoever needs to refresh something (the session).
 * - It also fires a `visibilitychange` on the document, so everything that already listens to it
 *   on the web (reminder scheduler, guided break clock) runs on native too without changes.
 * It does nothing in a browser.
 */
@Injectable({ providedIn: 'root' })
export class AppLifecycle {
  readonly #platform = inject(PlatformService);
  readonly #app = inject(APP_PLUGIN);
  readonly #document = inject(DOCUMENT);
  readonly #destroyRef = inject(DestroyRef);
  readonly #resumed = new Subject<void>();
  #started = false;

  /** Emits every time the app returns to the foreground. */
  readonly resumed: Observable<void> = this.#resumed.asObservable();

  async start(): Promise<void> {
    if (this.#started || !this.#platform.isNative()) return;
    this.#started = true;
    const handle = await this.#app.addListener('appStateChange', ({ isActive }) => {
      if (isActive) this.#resume();
    });
    this.#destroyRef.onDestroy(() => void handle.remove());
  }

  #resume(): void {
    this.#resumed.next();
    this.#document.dispatchEvent(new Event('visibilitychange'));
  }
}
