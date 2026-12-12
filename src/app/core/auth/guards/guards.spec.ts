import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { SessionStore } from '../session.store';
import { adminGuard } from './admin.guard';
import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';

function setup(session: { authenticated: boolean; admin?: boolean }) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: SessionStore,
        useValue: {
          isAuthenticated: signal(session.authenticated),
          isAdmin: signal(session.admin ?? false),
        },
      },
    ],
  });
  const router = TestBed.inject(Router);
  const run = (guard: typeof authGuard, url = '/metas') =>
    TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
  return { router, run };
}

const asUrl = (router: Router, result: unknown) => router.serializeUrl(result as UrlTree);

describe('authGuard', () => {
  it('lets a logged-in user through', () => {
    expect(setup({ authenticated: true }).run(authGuard)).toBe(true);
  });

  it('sends a guest to /login with the requested route', () => {
    const { router, run } = setup({ authenticated: false });
    expect(asUrl(router, run(authGuard, '/pausas/4?x=1'))).toBe(
      '/login?returnUrl=%2Fpausas%2F4%3Fx%3D1',
    );
  });

  it('does not carry an unsafe return URL', () => {
    const { router, run } = setup({ authenticated: false });
    expect(asUrl(router, run(authGuard, '//evil.example'))).toBe('/login');
  });
});

describe('guestGuard', () => {
  it('lets guests see login and register', () => {
    expect(setup({ authenticated: false }).run(guestGuard)).toBe(true);
  });

  it('sends a logged-in user to /inicio', () => {
    const { router, run } = setup({ authenticated: true });
    expect(asUrl(router, run(guestGuard))).toBe('/inicio');
  });
});

describe('adminGuard', () => {
  it('lets an admin through', () => {
    expect(setup({ authenticated: true, admin: true }).run(adminGuard, '/admin/roles')).toBe(true);
  });

  it('shows «No tienes permiso» (/sin-permiso) to a non-admin', () => {
    const { router, run } = setup({ authenticated: true, admin: false });
    expect(asUrl(router, run(adminGuard, '/admin/roles'))).toBe('/sin-permiso');
  });

  it('sends a guest to /login', () => {
    const { router, run } = setup({ authenticated: false });
    expect(asUrl(router, run(adminGuard, '/admin/roles'))).toBe(
      '/login?returnUrl=%2Fadmin%2Froles',
    );
  });
});
