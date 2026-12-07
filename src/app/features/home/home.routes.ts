import { Routes } from '@angular/router';
import { HomeApi } from './data-access/home.api';
import { HomeStore } from './home.store';

export default [
  {
    path: '',
    loadComponent: () => import('./pages/home-page/home-page'),
    providers: [HomeApi, HomeStore],
  },
] satisfies Routes;
