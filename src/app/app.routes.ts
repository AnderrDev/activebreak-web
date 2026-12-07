import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { adminGuard } from '@core/auth/guards/admin.guard';
import { authGuard } from '@core/auth/guards/auth.guard';
import { guestGuard } from '@core/auth/guards/guest.guard';

/**
 * Top-level routes (architecture §14). URLs are in Spanish because users see them.
 * - `/login`, `/registro`: guests only.
 * - Shell (navbar, bottom nav, toasts): needs a session; every feature is lazy loaded.
 *   `/sin-permiso` is where `adminGuard` sends people without the admin role.
 * - `**`: «No encontramos lo que buscas».
 */
export const routes: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión · ActiveBreak',
    canActivate: [guestGuard],
    loadComponent: () => import('@features/auth/pages/login-page/login-page'),
  },
  {
    path: 'registro',
    title: 'Crear cuenta · ActiveBreak',
    canActivate: [guestGuard],
    loadComponent: () => import('@features/auth/pages/register-page/register-page'),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('@core/layout/shell/shell'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        title: 'Inicio · ActiveBreak',
        loadChildren: () => import('@features/home/home.routes'),
      },
      {
        path: 'pausas',
        title: 'Pausas · ActiveBreak',
        loadChildren: () => import('@features/breaks/breaks.routes'),
      },
      {
        path: 'recordatorios',
        title: 'Recordatorios · ActiveBreak',
        loadChildren: () => import('@features/reminders/reminders.routes'),
      },
      {
        path: 'metas',
        title: 'Metas · ActiveBreak',
        loadChildren: () => import('@features/goals/goals.routes'),
      },
      {
        path: 'historial',
        title: 'Historial · ActiveBreak',
        loadChildren: () => import('@features/history/history.routes'),
      },
      {
        path: 'perfil',
        title: 'Mi perfil · ActiveBreak',
        loadChildren: () => import('@features/profile/profile.routes'),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadChildren: () => import('@features/admin/admin.routes'),
      },
      {
        path: 'sin-permiso',
        title: 'Sin permiso · ActiveBreak',
        loadComponent: () => import('@core/layout/forbidden/forbidden'),
      },
      {
        // Unknown route with a session: 404 inside the shell (navbar kept). Without a session this
        // does not match, so the top-level `**` below renders the same page without the shell.
        path: '**',
        title: 'No encontrado · ActiveBreak',
        canMatch: [() => inject(SessionStore).isAuthenticated()],
        loadComponent: () => import('@core/layout/not-found/not-found'),
      },
    ],
  },
  {
    path: '**',
    title: 'No encontrado · ActiveBreak',
    loadComponent: () => import('@core/layout/not-found/not-found'),
  },
];
