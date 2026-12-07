import { Routes } from '@angular/router';
import { RolesStore } from './data-access/roles.store';

export default [
  {
    path: '',
    providers: [RolesStore],
    loadComponent: () => import('./pages/roles-page/roles-page'),
  },
] satisfies Routes;
