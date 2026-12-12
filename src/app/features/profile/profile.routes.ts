import { Routes } from '@angular/router';
import { ProfileStore } from './data-access/profile.store';

export default [
  {
    path: '',
    data: { appBar: { back: '/inicio', title: 'Mi perfil' } },
    providers: [ProfileStore],
    loadComponent: () => import('./pages/profile-page/profile-page'),
  },
] satisfies Routes;
