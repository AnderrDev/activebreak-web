import { Routes } from '@angular/router';
import { UsersStore } from './data-access/users.store';

export default [
  {
    path: '',
    providers: [UsersStore],
    loadComponent: () => import('./pages/users-page/users-page'),
  },
] satisfies Routes;
