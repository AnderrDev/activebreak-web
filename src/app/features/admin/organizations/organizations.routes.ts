import { Routes } from '@angular/router';
import { OrganizationsStore } from './data-access/organizations.store';

export default [
  {
    path: '',
    providers: [OrganizationsStore],
    loadComponent: () => import('./pages/organizations-page/organizations-page'),
  },
] satisfies Routes;
