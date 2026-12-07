import { Routes } from '@angular/router';
import { BreaksAdminStore } from './data-access/breaks-admin.store';

export default [
  {
    path: '',
    providers: [BreaksAdminStore],
    loadComponent: () => import('./pages/breaks-page/breaks-page'),
  },
] satisfies Routes;
