import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface HubSection {
  readonly path: string;
  readonly icon: string;
  readonly title: string;
  readonly description: string;
}

/** Admin hub (S14, Figma «Admin · portada»): the five sections as a list, shown on phones. */
@Component({
  selector: 'ab-admin-hub',
  imports: [RouterLink],
  template: `
    <h1 class="visually-hidden">Administración</h1>
    <p class="text-body-secondary">Gestiona usuarios, catálogo y organizaciones.</p>
    <nav aria-label="Secciones de administración">
      <ul class="list-unstyled d-grid gap-2 mb-0">
        @for (section of sections; track section.path) {
          <li>
            <a class="ab-hub-item" [routerLink]="section.path">
              <span class="ab-hub-icon" aria-hidden="true">
                <i class="bi" [class]="'bi-' + section.icon"></i>
              </span>
              <span class="ab-hub-text">
                <span class="ab-hub-title">{{ section.title }}</span>
                <span class="ab-hub-description">{{ section.description }}</span>
              </span>
              <i class="bi bi-chevron-right ab-hub-chevron" aria-hidden="true"></i>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styles: `
    .ab-hub-item {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 4.5rem;
      padding: 0.75rem 1rem;
      color: var(--bs-body-color);
      text-decoration: none;
      background-color: var(--bs-body-bg);
      border: var(--bs-border-width) solid var(--bs-border-color);
      border-radius: 0.75rem;
    }
    .ab-hub-item:focus-visible {
      outline: 0;
      box-shadow: 0 0 0 0.25rem rgba(var(--bs-primary-rgb), 0.35);
    }
    .ab-hub-icon {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 50%;
      background-color: var(--bs-primary-bg-subtle);
      color: var(--bs-primary-text-emphasis);
      font-size: 1.25rem;
    }
    .ab-hub-text {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .ab-hub-title {
      font-weight: 600;
      font-size: 1.0625rem;
    }
    .ab-hub-description {
      font-size: 0.875rem;
      color: var(--bs-secondary-color);
    }
    .ab-hub-chevron {
      flex: none;
      color: var(--bs-secondary-color);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class AdminHub {
  protected readonly sections: readonly HubSection[] = [
    {
      path: '/admin/usuarios',
      icon: 'people',
      title: 'Usuarios',
      description: 'Rol, organización y estado de cada cuenta',
    },
    {
      path: '/admin/roles',
      icon: 'shield-lock',
      title: 'Roles',
      description: 'Roles del sistema y personalizados',
    },
    {
      path: '/admin/organizaciones',
      icon: 'building',
      title: 'Organizaciones',
      description: 'Empresas a las que pertenecen los usuarios',
    },
    {
      path: '/admin/categorias',
      icon: 'tag',
      title: 'Categorías de pausa',
      description: 'Agrupan el catálogo por zona o tipo',
    },
    {
      path: '/admin/pausas',
      icon: 'activity',
      title: 'Pausas y videos',
      description: 'Ejercicios del catálogo y su video',
    },
  ];
}
