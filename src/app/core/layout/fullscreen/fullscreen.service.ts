import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { PlatformService } from '@core/platform/platform.service';

/**
 * Fullscreen API of the whole page. Browsers without it (iPhone) report `supported` false and
 * every method does nothing, so callers can use it without checking. `enter()` must run from a
 * user gesture (a click), or the browser rejects it; the rejection is swallowed.
 *
 * Never used in the native app: WKWebView reports the API as enabled, but entering fullscreen
 * crashes the iOS app (WKFullScreenWindowController), and Android's WebView has no support
 * without a native handler. There the guided session keeps its immersive layout instead.
 */
@Injectable({ providedIn: 'root' })
export class Fullscreen {
  readonly #document = inject(DOCUMENT);
  readonly #active = signal(this.#document.fullscreenElement !== null);

  readonly supported =
    !inject(PlatformService).isNative() && this.#document.fullscreenEnabled === true;
  /** True while the page is in fullscreen (also after the user left it with Esc: false). */
  readonly active = this.#active.asReadonly();

  constructor() {
    const sync = () => this.#active.set(this.#document.fullscreenElement !== null);
    this.#document.addEventListener('fullscreenchange', sync);
    inject(DestroyRef).onDestroy(() =>
      this.#document.removeEventListener('fullscreenchange', sync),
    );
  }

  async enter(): Promise<void> {
    if (!this.supported || this.#document.fullscreenElement) return;
    try {
      await this.#document.documentElement.requestFullscreen();
    } catch {
      // Denied (no user gesture, or blocked by the browser): the screen still fills the window.
    }
  }

  async exit(): Promise<void> {
    if (!this.#document.fullscreenElement) return;
    try {
      await this.#document.exitFullscreen();
    } catch {
      // Already out.
    }
  }
}
