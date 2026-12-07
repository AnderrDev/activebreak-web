import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/** Re-check for a new version when the tab comes back after being hidden this long. */
const RECHECK_AFTER_HIDDEN_MS = 30 * 60 * 1000;

/**
 * Tells the app when the service worker has downloaded a new version (`updateAvailable`) and
 * reloads the page to use it. An `unrecoverable` state (the worker lost files of the running
 * version) reloads right away, because the page cannot keep working.
 * It does nothing when the service worker is disabled (dev server, unsupported browsers).
 */
@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  readonly #swUpdate = inject(SwUpdate);
  readonly #document = inject(DOCUMENT);
  readonly #updateAvailable = signal(false);
  #hiddenAt: number | null = null;

  /** True once a new version is ready and the user has not applied it yet. */
  readonly updateAvailable = this.#updateAvailable.asReadonly();

  constructor() {
    if (!this.#swUpdate.isEnabled) return;
    const destroyRef = inject(DestroyRef);

    const versions = this.#swUpdate.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') this.#updateAvailable.set(true);
    });
    const unrecoverable = this.#swUpdate.unrecoverable.subscribe(() => this.reload());
    destroyRef.onDestroy(() => {
      versions.unsubscribe();
      unrecoverable.unsubscribe();
    });

    // Long-lived tabs (an installed app can stay open for days) look for updates on return.
    const onVisibility = (): void => {
      if (this.#document.visibilityState === 'hidden') {
        this.#hiddenAt = Date.now();
      } else if (this.#hiddenAt !== null && Date.now() - this.#hiddenAt > RECHECK_AFTER_HIDDEN_MS) {
        this.#hiddenAt = null;
        this.#swUpdate.checkForUpdate().catch(() => undefined);
      }
    };
    this.#document.addEventListener('visibilitychange', onVisibility);
    destroyRef.onDestroy(() =>
      this.#document.removeEventListener('visibilitychange', onVisibility),
    );
  }

  /** Activates the downloaded version and reloads so every file comes from the same version. */
  async update(): Promise<void> {
    try {
      await this.#swUpdate.activateUpdate();
    } catch {
      // Reloading is enough: the browser then picks the newest version by itself.
    }
    this.reload();
  }

  /** Reloads the page (the whole app restarts with the active version). */
  reload(): void {
    this.#document.location.reload();
  }
}
