import { Routes } from '@angular/router';
import { HistoryApi } from './data-access/history.api';
import { HistoryStore } from './history.store';

export default [
  {
    path: '',
    loadComponent: () => import('./pages/history-page/history-page'),
    providers: [HistoryApi, HistoryStore],
  },
] satisfies Routes;
