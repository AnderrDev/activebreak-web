import { Routes } from '@angular/router';
import { adminHubGuard } from './pages/admin-hub/admin-hub.guard';

// Each admin module owns its routes file (and its store providers) in its own folder.
export default [
  {
    // Phones: the section list. From 576 px up the guard redirects to «Usuarios».
    path: '',
    pathMatch: 'full',
    title: 'Administración · ActiveBreak',
    data: { appBar: { back: '/inicio', title: 'Administración' } },
    canActivate: [adminHubGuard],
    loadComponent: () => import('./pages/admin-hub/admin-hub'),
  },
  {
    path: 'usuarios',
    title: 'Usuarios · ActiveBreak',
    data: { appBar: { back: '/admin', title: 'Usuarios' } },
    loadChildren: () => import('./users/users.routes'),
  },
  {
    path: 'roles',
    title: 'Roles · ActiveBreak',
    data: { appBar: { back: '/admin', title: 'Roles' } },
    loadChildren: () => import('./roles/roles.routes'),
  },
  {
    path: 'organizaciones',
    title: 'Organizaciones · ActiveBreak',
    data: { appBar: { back: '/admin', title: 'Organizaciones' } },
    loadChildren: () => import('./organizations/organizations.routes'),
  },
  {
    path: 'categorias',
    title: 'Categorías · ActiveBreak',
    data: { appBar: { back: '/admin', title: 'Categorías' } },
    loadChildren: () => import('./categories/categories.routes'),
  },
  {
    path: 'pausas',
    title: 'Pausas y videos · ActiveBreak',
    data: { appBar: { back: '/admin', title: 'Pausas y videos' } },
    loadChildren: () => import('./breaks/breaks.routes'),
  },
] satisfies Routes;
