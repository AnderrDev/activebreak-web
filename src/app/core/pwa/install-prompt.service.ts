import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { PlatformService } from '@core/platform/platform.service';

/** Chromium's `beforeinstallprompt` event (not in the standard DOM typings). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallResult = 'accepted' | 'dismissed' | 'unavailable';

/**
 * Keeps the `beforeinstallprompt` event so a screen can offer «Instala ActiveBreak» later.
 * It is created at startup (app initializer) because the event can fire before any screen exists.
 */
@Injectable({ providedIn: 'root' })
export class InstallPromptService {
  readonly #event = signal<BeforeInstallPromptEvent | null>(null);

  /** True when the browser offered installation and the user has not used it yet. */
  readonly canInstall = computed(() => this.#event() !== null);

  constructor() {
    // The native app is already installed: never offer «Instalar app» there.
    if (inject(PlatformService).isNative()) return;
    const win = inject(DOCUMENT).defaultView;
    if (!win) return;
    win.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.#event.set(event as BeforeInstallPromptEvent);
    });
    win.addEventListener('appinstalled', () => this.#event.set(null));
  }

  /** Shows the browser install prompt. The event can only be used once. */
  async install(): Promise<InstallResult> {
    const event = this.#event();
    if (!event) return 'unavailable';
    await event.prompt();
    const { outcome } = await event.userChoice;
    this.#event.set(null);
    return outcome;
  }
}
