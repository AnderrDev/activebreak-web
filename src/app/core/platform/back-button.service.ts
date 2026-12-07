import { Location } from '@angular/common';
import { DestroyRef, inject, Injectable, Injector } from '@angular/core';
import { Router } from '@angular/router';
import { APP_PLUGIN } from './native-plugins';
import { PlatformService } from './platform.service';

/** Screens where the Android back button leaves the app instead of going back. */
const EXIT_PATHS: readonly string[] = ['/inicio', '/login'];
const HOME_URL = '/inicio';

/** Path of a router url, without query string or fragment. */
export function pathOf(url: string): string {
  return url.split(/[?#]/)[0] ?? '';
}

/**
 * Android back button (`backButton` of `@capacitor/app`), in this order:
 * 1. Closes the modal or the side menu that is open.
 * 2. On `/inicio` or `/login`, leaves the app.
 * 3. Anywhere else goes back in the history through the router, so guards such as
 *    `leaveSessionGuard` (guided break) still ask before leaving.
 * It does nothing in a browser.
 */
@Injectable({ providedIn: 'root' })
export class BackButtonService {
  readonly #platform = inject(PlatformService);
  readonly #app = inject(APP_PLUGIN);
  readonly #router = inject(Router);
  readonly #location = inject(Location);
  readonly #injector = inject(Injector);
  readonly #destroyRef = inject(DestroyRef);
  #started = false;

  async start(): Promise<void> {
    if (this.#started || !this.#platform.isNative()) return;
    this.#started = true;
    const handle = await this.#app.addListener('backButton', ({ canGoBack }) => {
      void this.#onBack(canGoBack);
    });
    this.#destroyRef.onDestroy(() => void handle.remove());
  }

  async #onBack(canGoBack: boolean): Promise<void> {
    if (await this.#closeOverlay()) return;
    if (EXIT_PATHS.includes(pathOf(this.#router.url))) {
      await this.#app.exitApp();
    } else if (canGoBack) {
      this.#location.back();
    } else {
      // Opened on a deep link: there is no history to go back to.
      await this.#router.navigateByUrl(HOME_URL);
    }
  }

  /** Closes the open modal or side menu. Returns true if there was one. */
  async #closeOverlay(): Promise<boolean> {
    // Lazy: ng-bootstrap stays out of the initial bundle. If it was never loaded, nothing is open.
    const [{ NgbModal }, { NgbOffcanvas }] = await Promise.all([
      import('@ng-bootstrap/ng-bootstrap/modal'),
      import('@ng-bootstrap/ng-bootstrap/offcanvas'),
    ]);
    const modals = this.#injector.get(NgbModal);
    if (modals.hasOpenModals()) {
      modals.dismissAll();
      return true;
    }
    const offcanvas = this.#injector.get(NgbOffcanvas);
    if (offcanvas.hasOpenOffcanvas()) {
      offcanvas.dismiss();
      return true;
    }
    return false;
  }
}
