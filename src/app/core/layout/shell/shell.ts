import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { OfflineNotice } from '../../pwa/offline-notice';
import { BottomNav } from '../bottom-nav/bottom-nav';
import { Navbar } from '../navbar/navbar';

/** True when the active route (or a parent) declares `data: { immersive: true }`. */
export function isImmersive(snapshot: ActivatedRouteSnapshot | null): boolean {
  for (let route = snapshot; route; route = route.firstChild) {
    if (route.data['immersive'] === true) return true;
  }
  return false;
}

/**
 * Frame of every logged-in screen: navbar, «Sin conexión» banner, content, phone nav and toasts.
 * A route with `data: { immersive: true }` (the guided break) hides the navbar, the banner and the
 * phone nav so the content takes the whole window.
 */
@Component({
  selector: 'ab-shell',
  imports: [RouterOutlet, Navbar, BottomNav, OfflineNotice],
  template: `
    <button
      type="button"
      class="btn btn-light visually-hidden-focusable position-absolute m-2"
      (click)="content.focus()"
    >
      Saltar al contenido
    </button>
    @if (!immersive()) {
      <ab-navbar />
      <ab-offline-notice />
    }
    <main #content class="container-xl ab-main" [class.pb-3]="immersive()" tabindex="-1">
      <router-outlet />
    </main>
    @if (!immersive()) {
      <ab-bottom-nav />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Shell {
  readonly #router = inject(Router);

  protected readonly immersive = toSignal(
    this.#router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => isImmersive(this.#router.routerState.snapshot.root)),
    ),
    { requireSync: true },
  );
}
