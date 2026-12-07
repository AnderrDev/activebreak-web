import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  Router,
} from '@angular/router';
import { Style } from '@capacitor/status-bar';
import { filter, firstValueFrom, race, timer } from 'rxjs';
import { SPLASH_SCREEN_PLUGIN, STATUS_BAR_PLUGIN } from './native-plugins';
import { PlatformService } from './platform.service';

/** `$primary` of the theme (`src/styles/_variables.scss`). */
export const BRAND_COLOR = '#0d7068';
/** Class on `<html>` that turns on the native-only styles (status bar cap). */
export const NATIVE_CLASS = 'ab-native';
/** The splash never stays longer than this, even if the first navigation does not finish. */
export const SPLASH_MAX_WAIT_MS = 4000;
/** Lets the first screen paint before the splash fades out, so no blank frame shows. */
export const SPLASH_PAINT_DELAY_MS = 50;
const SPLASH_FADE_MS = 200;

/**
 * Native look of the shell: brand status bar with light text and the splash screen.
 * - Marks `<html>` with `ab-native` (CSS paints the brand color under the status bar, because on
 *   modern Android and on iOS the web content goes edge to edge).
 * - Hides the splash once the first navigation is done (guards have resolved the session), after
 *   a short paint delay, or at most after `SPLASH_MAX_WAIT_MS`.
 * It does nothing in a browser.
 */
@Injectable({ providedIn: 'root' })
export class NativeChrome {
  readonly #platform = inject(PlatformService);
  readonly #statusBar = inject(STATUS_BAR_PLUGIN);
  readonly #splash = inject(SPLASH_SCREEN_PLUGIN);
  readonly #router = inject(Router);
  readonly #document = inject(DOCUMENT);
  #started = false;

  async start(): Promise<void> {
    if (this.#started || !this.#platform.isNative()) return;
    this.#started = true;
    this.#document.documentElement.classList.add(NATIVE_CLASS);
    // Independent calls: iOS rejects the background color (it is not configurable there).
    await Promise.all([
      this.#statusBar.setStyle({ style: Style.Dark }).catch(() => undefined),
      this.#statusBar.setBackgroundColor({ color: BRAND_COLOR }).catch(() => undefined),
    ]);
    await this.#hideSplashWhenReady();
  }

  /**
   * Hides or shows the status bar (the guided break hides it, the native stand-in for fullscreen).
   * Does nothing in a browser; a plugin failure is ignored.
   */
  async setStatusBarHidden(hidden: boolean): Promise<void> {
    if (!this.#platform.isNative()) return;
    await (hidden ? this.#statusBar.hide() : this.#statusBar.show()).catch(() => undefined);
  }

  async #hideSplashWhenReady(): Promise<void> {
    const firstNavigation = this.#router.navigated
      ? Promise.resolve()
      : firstValueFrom(
          race(
            this.#router.events.pipe(
              filter(
                (event) =>
                  event instanceof NavigationEnd ||
                  event instanceof NavigationCancel ||
                  event instanceof NavigationError ||
                  event instanceof NavigationSkipped,
              ),
            ),
            timer(SPLASH_MAX_WAIT_MS),
          ),
        );
    await firstNavigation;
    await new Promise<void>((resolve) => setTimeout(resolve, SPLASH_PAINT_DELAY_MS));
    await this.#splash.hide({ fadeOutDuration: SPLASH_FADE_MS }).catch(() => undefined);
  }
}
