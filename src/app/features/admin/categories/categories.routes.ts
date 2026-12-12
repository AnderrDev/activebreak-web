import { Routes } from '@angular/router';
import { CategoriesStore } from './data-access/categories.store';

export default [
  {
    path: '',
    providers: [CategoriesStore],
    loadComponent: () => import('./pages/categories-page/categories-page'),
  },
] satisfies Routes;
