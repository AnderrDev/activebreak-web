import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { NgbConfig } from '@ng-bootstrap/ng-bootstrap/config';
import { SessionStore } from '../auth/session.store';
import { ToastService } from '../feedback/toast.service';
import { NetworkStatus } from '../http/network-status';
import Forbidden from './forbidden/forbidden';
import NotFound from './not-found/not-found';
import Shell from './shell/shell';
import { ToastContainer } from './toast-container/toast-container';

describe('error pages', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('forbidden: «No tienes permiso» with a button to /inicio', () => {
    const fixture = TestBed.createComponent(Forbidden);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain('No tienes permiso');
    const link = root.querySelector('a.btn');
    expect(link?.textContent?.trim()).toBe('Ir al inicio');
    expect(link?.getAttribute('href')).toBe('/inicio');
  });

  it('not found: «No encontramos lo que buscas» with «Volver»', () => {
    const fixture = TestBed.createComponent(NotFound);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain('No encontramos lo que buscas');
    expect(root.querySelector('a.btn')?.textContent?.trim()).toBe('Volver');
  });
});

describe('ToastContainer', () => {
  it('renders the toasts of ToastService in an aria-live region and dismisses them', () => {
    const config = new NgbConfig();
    config.animation = false;
    TestBed.configureTestingModule({ providers: [{ provide: NgbConfig, useValue: config }] });
    const toasts = TestBed.inject(ToastService);
    const fixture = TestBed.createComponent(ToastContainer);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[aria-live="polite"]')).not.toBeNull();

    toasts.error('Algo salió mal. Inténtalo de nuevo en unos segundos.');
    toasts.success('Meta eliminada correctamente');
    fixture.detectChanges();
    const items = Array.from(root.querySelectorAll('ngb-toast'));
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Inténtalo de nuevo');
    expect(items[1].textContent).toContain('Meta eliminada correctamente');

    (items[0].querySelector('.btn-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('ngb-toast').length).toBe(1);
  });
});

describe('Shell', () => {
  function setup(routes: Routes = []) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: SessionStore,
          useValue: {
            isAdmin: signal(false),
            user: signal(null),
            payload: signal({ id: 3, email: 'ana@example.com', role: 'user', iat: 0, exp: 1 }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Shell);
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('has navbar, main and bottom nav, and no offline banner while online', () => {
    const { root } = setup();
    expect(root.querySelector('ab-navbar')).not.toBeNull();
    expect(root.querySelector('main router-outlet')).not.toBeNull();
    expect(root.querySelector('ab-bottom-nav')).not.toBeNull();
    expect(root.textContent).not.toContain('Sin conexión');
  });

  it('shows the dark «Sin conexión» banner when the network is down', () => {
    const { fixture, root } = setup();
    TestBed.inject(NetworkStatus).markOffline();
    fixture.detectChanges();
    const banner = root.querySelector('[role="status"]');
    expect(banner?.textContent).toContain('Sin conexión');
    expect(banner?.classList).toContain('bg-dark');
    TestBed.inject(NetworkStatus).markOnline();
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')).toBeNull();
  });

  it('hides navbar, banner and phone nav on an immersive route and brings them back after', async () => {
    const { fixture, root } = setup([
      { path: 'inicio', component: NotFound },
      { path: 'en-curso', component: NotFound, data: { immersive: true } },
    ]);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/en-curso');
    fixture.detectChanges();
    expect(root.querySelector('ab-navbar')).toBeNull();
    expect(root.querySelector('ab-bottom-nav')).toBeNull();
    expect(root.querySelector('main')).not.toBeNull();

    await router.navigateByUrl('/inicio');
    fixture.detectChanges();
    expect(root.querySelector('ab-navbar')).not.toBeNull();
    expect(root.querySelector('ab-bottom-nav')).not.toBeNull();
  });
});
