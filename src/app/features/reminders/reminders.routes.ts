import { Routes } from '@angular/router';
import { RemindersApi } from './data-access/reminders.api';
import { RemindersStore } from './data-access/reminders.store';

export default [
  {
    path: '',
    providers: [RemindersApi, RemindersStore],
    loadComponent: () => import('./pages/reminders-page/reminders-page'),
  },
] satisfies Routes;
