import { Routes } from '@angular/router';
import { BreakDetailStore } from './data-access/break-detail.store';
import { BreakSessionStore } from './data-access/break-session.store';
import { BreaksCatalogStore } from './data-access/breaks-catalog.store';
import { leaveSessionGuard } from './pages/break-session-page/leave-session.guard';

export default [
  {
    path: '',
    providers: [BreaksCatalogStore],
    loadComponent: () => import('./pages/breaks-page/breaks-page'),
  },
  {
    path: ':id',
    title: 'Detalle de pausa · ActiveBreak',
    data: { heading: 'Detalle de pausa', appBar: { back: '/pausas', title: 'Detalle de pausa' } },
    providers: [BreakDetailStore],
    loadComponent: () => import('./pages/break-detail-page/break-detail-page'),
  },
  {
    path: ':id/en-curso',
    title: 'Pausa en curso · ActiveBreak',
    data: { heading: 'Pausa en curso', immersive: true },
    providers: [BreakSessionStore],
    canDeactivate: [leaveSessionGuard],
    loadComponent: () => import('./pages/break-session-page/break-session-page'),
  },
] satisfies Routes;
