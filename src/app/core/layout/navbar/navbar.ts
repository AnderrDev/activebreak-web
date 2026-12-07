import { ChangeDetectionStrategy, Component, computed, inject, TemplateRef } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { isActive, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap/dropdown';
import { NgbOffcanvas } from '@ng-bootstrap/ng-bootstrap/offcanvas';
import { SessionStore } from '../../auth/session.store';
import { appBarOf } from '../app-bar';

interface NavLink {
  readonly path: string;
  readonly label: string;
}

export const MAIN_LINKS: readonly NavLink[] = [
  { path: '/inicio', label: 'Inicio' },
  { path: '/pausas', label: 'Pausas' },
  { path: '/recordatorios', label: 'Recordatorios' },
  { path: '/metas', label: 'Metas' },
  { path: '/historial', label: 'Historial' },
];

export const ADMIN_LINKS: readonly NavLink[] = [
  { path: '/admin/usuarios', label: 'Usuarios' },
  { path: '/admin/roles', label: 'Roles' },
  { path: '/admin/organizaciones', label: 'Organizaciones' },
  { path: '/admin/categorias', label: 'Categorías' },
  { path: '/admin/pausas', label: 'Pausas y videos' },
];

/**
 * `BS/Navbar` (and its admin variant): links, «Administración» (admins only) and the user menu.
 * On phones, a route with `data.appBar` swaps the brand for a «Volver» button and the screen title.
 */
@Component({
  selector: 'ab-navbar',
  imports: [
    RouterLink,
    RouterLinkActive,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
  ],
  templateUrl: './navbar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Navbar {
  readonly #session = inject(SessionStore);
  readonly #offcanvas = inject(NgbOffcanvas);

  protected readonly mainLinks = MAIN_LINKS;
  protected readonly adminLinks = ADMIN_LINKS;
  protected readonly isAdmin = this.#session.isAdmin;
  readonly #router = inject(Router);

  /** Child-screen config of the active route (phones show «Volver» + title instead of the brand). */
  protected readonly appBar = toSignal(
    this.#router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => appBarOf(this.#router.routerState.snapshot.root)),
    ),
    { requireSync: true },
  );
  protected readonly adminActive = isActive('/admin', inject(Router), {
    paths: 'subset',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  });

  /** Full name; until `GET /users/:id` answers, the email of the token. */
  protected readonly displayName = computed(
    () => this.#session.user()?.name ?? this.#session.payload()?.email ?? '',
  );

  protected readonly initials = computed(() => {
    const letters = this.displayName()
      .split(/\s+/)
      .filter((word) => word.length > 0)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase());
    return letters.join('');
  });

  protected openMenu(menu: TemplateRef<unknown>): void {
    this.#offcanvas.open(menu, {
      position: 'start',
      panelClass: 'text-bg-dark',
      ariaLabelledBy: 'ab-offcanvas-title',
    });
  }

  protected logout(): void {
    this.#session.logout();
  }
}
