import { Routes } from '@angular/router';
import { GoalsApi } from './data-access/goals.api';
import { GoalsStore } from './goals.store';

export default [
  {
    path: '',
    loadComponent: () => import('./pages/goals-page/goals-page'),
    providers: [GoalsApi, GoalsStore],
  },
] satisfies Routes;
