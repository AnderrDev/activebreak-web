import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { adminHubGuard } from './admin-hub.guard';
import AdminHub from './admin-hub';

function stubPhone(matches: boolean): void {
  vi.stubGlobal('matchMedia', undefined);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches, addEventListener: () => undefined }),
  });
}

describe('Admin hub', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'matchMedia');
    vi.unstubAllGlobals();
  });

  async function open(phone: boolean) {
    stubPhone(phone);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'admin', canActivate: [adminHubGuard], component: AdminHub },
          { path: 'admin/usuarios', component: AdminHub },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin');
    return harness;
  }

  it('lists the five sections with links on a phone', async () => {
    const harness = await open(true);
    const links = Array.from((harness.routeNativeElement as HTMLElement).querySelectorAll('a')).map(
      (a) => [a.textContent?.replace(/\s+/g, ' ').trim(), a.getAttribute('href')],
    );
    expect(TestBed.inject(Router).url).toBe('/admin');
    expect(links.map((l) => l[1])).toEqual([
      '/admin/usuarios',
      '/admin/roles',
      '/admin/organizaciones',
      '/admin/categorias',
      '/admin/pausas',
    ]);
    expect(links[4][0]).toContain('Pausas y videos');
  });

  it('redirects to the users list from 576 px up', async () => {
    await open(false);
    expect(TestBed.inject(Router).url).toBe('/admin/usuarios');
  });
});
