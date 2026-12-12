import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SessionStore } from '@core/auth/session.store';
import { PlatformService } from '@core/platform/platform.service';
import { InstallPromptService } from '@core/pwa/install-prompt.service';
import { ApiError } from '@shared/models';
import LoginPage from './login-page';

@Component({ template: 'dummy' })
class Dummy {}

async function setup(url = '/login', native = false) {
  const login = vi.fn<(credentials: { email: string; password: string }) => Promise<void>>();
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'login', component: LoginPage },
          { path: 'registro', component: Dummy },
          { path: 'inicio', component: Dummy },
          { path: 'metas', component: Dummy },
        ],
        withComponentInputBinding(),
      ),
      { provide: SessionStore, useValue: { login } },
      ...(native
        ? [
            { provide: PlatformService, useValue: { isNative: () => true } },
            { provide: InstallPromptService, useValue: { canInstall: () => true } },
          ]
        : []),
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  const root = harness.routeNativeElement as HTMLElement;

  const field = (label: string) => {
    const labelElement = Array.from(root.querySelectorAll('label')).find(
      (item) => item.textContent?.trim() === label,
    );
    return root.querySelector<HTMLInputElement>(`#${labelElement?.getAttribute('for')}`)!;
  };
  const type = (label: string, value: string) => {
    const input = field(label);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const button = () => root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  return { harness, root, login, type, submit, button, router: TestBed.inject(Router) };
}

const apiError = (status: number, message: string): ApiError => ({ status, message, errors: [] });

describe('LoginPage', () => {
  it('shows the labels, the button, the session note and the register link', async () => {
    const { root, button } = await setup();
    const text = root.textContent ?? '';
    expect(text).toContain('Correo electrónico');
    expect(text).toContain('Contraseña');
    expect(button().textContent?.trim()).toBe('Entrar');
    expect(text).toContain('Tu sesión queda abierta hasta que cierres aquí');
    expect(root.querySelector('a[href="/registro"]')?.textContent).toContain('Regístrate');
  });

  it('does not call the API with an empty or invalid form and shows the field errors', async () => {
    const { root, login, type, submit } = await setup();
    await submit();
    expect(login).not.toHaveBeenCalled();
    expect(root.querySelectorAll('.invalid-feedback').length).toBe(2);

    type('Correo electrónico', 'no-es-correo');
    type('Contraseña', 'x');
    await submit();
    expect(login).not.toHaveBeenCalled();
  });

  it('on success goes to /inicio', async () => {
    const { login, type, submit, router } = await setup();
    login.mockResolvedValue();
    type('Correo electrónico', ' ana@example.com ');
    type('Contraseña', 'Secreta123');
    await submit();
    expect(login).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'Secreta123' });
    expect(router.url).toBe('/inicio');
  });

  it('on success goes to the returnUrl', async () => {
    const { login, type, submit, router } = await setup('/login?returnUrl=%2Fmetas');
    login.mockResolvedValue();
    type('Correo electrónico', 'ana@example.com');
    type('Contraseña', 'Secreta123');
    await submit();
    expect(router.url).toBe('/metas');
  });

  it('ignores a returnUrl that points outside the app', async () => {
    const { login, type, submit, router } = await setup(
      '/login?returnUrl=https%3A%2F%2Fevil.example',
    );
    login.mockResolvedValue();
    type('Correo electrónico', 'ana@example.com');
    type('Contraseña', 'Secreta123');
    await submit();
    expect(router.url).toBe('/inicio');
  });

  it('shows the API message in an alert-danger on 401 and keeps the button enabled', async () => {
    const { root, login, type, submit, button } = await setup();
    login.mockRejectedValue(apiError(401, 'Credenciales inválidas'));
    type('Correo electrónico', 'ana@example.com');
    type('Contraseña', 'mala-clave1');
    await submit();
    const alert = root.querySelector('.alert');
    expect(alert?.classList).toContain('alert-danger');
    expect(alert?.textContent).toContain('Credenciales inválidas');
    expect(button().disabled).toBe(false);
  });

  it('shows an alert-warning and disables the button on 429', async () => {
    const { root, login, type, submit, button } = await setup();
    login.mockRejectedValue(apiError(429, 'Demasiados intentos. Espera unos minutos.'));
    type('Correo electrónico', 'ana@example.com');
    type('Contraseña', 'mala-clave1');
    await submit();
    expect(root.querySelector('.alert')?.classList).toContain('alert-warning');
    expect(button().disabled).toBe(true);
    // A further click does nothing.
    await submit();
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('never shows the install card in the native app', async () => {
    const { root } = await setup('/login', true);
    expect(root.textContent).not.toContain('Instala ActiveBreak');
  });

  it('shows the install card only when the browser offered installation', async () => {
    const { root, harness } = await setup();
    expect(root.textContent).not.toContain('Instala ActiveBreak');
    window.dispatchEvent(
      Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: () => Promise.resolve(),
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      }),
    );
    harness.detectChanges();
    expect(root.textContent).toContain('Instala ActiveBreak');
    expect(root.textContent).toContain('Instalar');
  });
});
