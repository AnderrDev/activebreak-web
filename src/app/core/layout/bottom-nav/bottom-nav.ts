import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface BottomLink {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

/** `AB/Mobile Bottom Nav`: only on phones (< 576 px). */
@Component({
  selector: 'ab-bottom-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="ab-bottom-nav d-sm-none fixed-bottom bg-body" aria-label="Navegación inferior">
      <ul class="nav nav-fill h-100 flex-nowrap">
        @for (link of links; track link.path) {
          <li class="nav-item">
            <a
              class="nav-link d-flex flex-column align-items-center justify-content-center gap-1 h-100 px-1"
              [routerLink]="link.path"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
            >
              <i class="bi fs-5" [class]="'bi-' + link.icon" aria-hidden="true"></i>
              {{ link.label }}
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomNav {
  protected readonly links: readonly BottomLink[] = [
    { path: '/inicio', label: 'Inicio', icon: 'house' },
    { path: '/pausas', label: 'Pausas', icon: 'grid' },
    { path: '/recordatorios', label: 'Avisos', icon: 'bell' },
    { path: '/metas', label: 'Metas', icon: 'bullseye' },
    { path: '/historial', label: 'Historial', icon: 'clock-history' },
  ];
}
