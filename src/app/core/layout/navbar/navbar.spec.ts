import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { NgbConfig } from '@ng-bootstrap/ng-bootstrap/config';
import { User } from '@shared/models';
import { SessionStore } from '../../auth/session.store';
import { BottomNav } from '../bottom-nav/bottom-nav';
import { Navbar } from './navbar';

const ana: User = {
  id: 3,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'medium',
  active: true,
};

function setup(options: { admin: boolean; user?: User | null; routes?: Routes }) {
  const logout = vi.fn();
  const config = new NgbConfig();
  config.animation = false;
  TestBed.configureTestingModule({
    providers: [
      provideRouter(options.routes ?? []),
      { provide: NgbConfig, useValue: config },
      {
        provide: SessionStore,
        useValue: {
          isAdmin: signal(options.admin),
          user: signal(options.user === undefined ? ana : options.user),
          payload: signal({ id: 3, email: 'ana@example.com', role: 'user', iat: 0, exp: 1 }),
          logout,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Navbar);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement, logout };
}

const labels = (root: HTMLElement, selector: string) =>
  Array.from(root.querySelectorAll(selector)).map((el) => el.textContent?.trim());

describe('Navbar', () => {
  it('shows the five links and the user name', () => {
    const { root } = setup({ admin: false });
    expect(labels(root, 'ul.navbar-nav > li > a.nav-link')).toEqual([
      'Inicio',
      'Pausas',
      'Recordatorios',
      'Metas',
      'Historial',
    ]);
    expect(root.textContent).toContain('Ana Torres');
    expect(root.querySelector('.ab-avatar')?.textContent?.trim()).toBe('AT');
  });

  it('hides «Administración» for a regular user', () => {
    const { root } = setup({ admin: false });
    expect(root.textContent).not.toContain('Administración');
  });

  it('shows «Administración» with its five entries for an admin', () => {
    const { root } = setup({ admin: true });
    expect(root.textContent).toContain('Administración');
    expect(labels(root, 'ul.navbar-nav .dropdown-menu a')).toEqual([
      'Usuarios',
      'Roles',
      'Organizaciones',
      'Categorías',
      'Pausas y videos',
    ]);
  });

  it('user menu has «Mi perfil» and «Cerrar sesión», which logs out', () => {
    const { root, logout } = setup({ admin: false });
    const menu = root.querySelectorAll('.dropdown-menu')[0] as HTMLElement;
    expect(menu.textContent).toContain('Mi perfil');
    const button = Array.from(menu.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cerrar sesión'),
    ) as HTMLButtonElement;
    button.click();
    expect(logout).toHaveBeenCalled();
  });

  it('opens the user menu aligned to the right edge (M-01)', () => {
    const { root } = setup({ admin: false });
    const menu = root.querySelectorAll('.dropdown-menu')[0] as HTMLElement;
    expect(menu.classList).toContain('dropdown-menu-end');
  });

  describe('app bar (child screens)', () => {
    const blank = class {};
    const routes: Routes = [
      { path: 'inicio', component: blank },
      {
        path: 'pausas/:id',
        component: blank,
        data: { appBar: { back: '/pausas', title: 'Detalle de pausa' } },
      },
    ];

    it('keeps the brand and no back button on root screens', async () => {
      const { fixture, root } = setup({ admin: false, routes });
      await TestBed.inject(Router).navigateByUrl('/inicio');
      await fixture.whenStable();
      expect(root.querySelector('a[aria-label="Volver"]')).toBeNull();
      expect(root.querySelector('.navbar-brand')?.classList).toContain('d-flex');
    });

    it('shows «Volver» and the title instead of the brand on phones for a child route', async () => {
      const { fixture, root } = setup({ admin: false, routes });
      await TestBed.inject(Router).navigateByUrl('/pausas/4');
      await fixture.whenStable();
      const back = root.querySelector('a[aria-label="Volver"]') as HTMLAnchorElement;
      expect(back.getAttribute('href')).toBe('/pausas');
      expect(back.classList).toContain('ab-icon-btn');
      expect(back.classList).toContain('d-sm-none');
      expect(root.querySelector('.ab-app-bar-title')?.textContent).toBe('Detalle de pausa');
      const brand = root.querySelector('.navbar-brand') as HTMLElement;
      expect(brand.classList).toContain('d-none');
      expect(brand.classList).toContain('d-sm-flex');
    });
  });

  it('falls back to the email of the token while the user loads', () => {
    const { root } = setup({ admin: false, user: null });
    expect(root.textContent).toContain('ana@example.com');
  });
});

describe('BottomNav', () => {
  it('has Inicio, Pausas, Avisos, Metas and Historial and is hidden from sm up', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BottomNav);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(labels(root, 'a')).toEqual(['Inicio', 'Pausas', 'Avisos', 'Metas', 'Historial']);
    expect(root.querySelector('nav')?.classList).toContain('d-sm-none');
  });
});
