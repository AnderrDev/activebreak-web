import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { AuthApi } from '@core/auth/auth.api';
import { SessionStore } from '@core/auth/session.store';
import { ApiError, RegisterRequest, User } from '@shared/models';
import RegisterPage from './register-page';

@Component({ template: 'dummy' })
class Dummy {}

const created: User = {
  id: 9,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'medium',
  active: true,
};

async function setup() {
  const register = vi.fn<(request: RegisterRequest) => ReturnType<AuthApi['register']>>();
  const login = vi.fn<(credentials: { email: string; password: string }) => Promise<void>>();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'registro', component: RegisterPage },
        { path: 'login', component: Dummy },
        { path: 'inicio', component: Dummy },
      ]),
      { provide: AuthApi, useValue: { register } },
      { provide: SessionStore, useValue: { login } },
    ],
  });
  const harness = await RouterTestingHarness.create('/registro');
  const root = harness.routeNativeElement as HTMLElement;

  const control = (label: string) => {
    const labelElement = Array.from(root.querySelectorAll('label')).find((item) =>
      item.textContent?.trim().startsWith(label),
    );
    return root.querySelector<HTMLInputElement | HTMLSelectElement>(
      `#${labelElement?.getAttribute('for')}`,
    )!;
  };
  const type = (label: string, value: string) => {
    const element = control(label);
    element.value = value;
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input'));
  };
  const chooseLevel = (value: string) => {
    root.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)!.click();
  };
  const fillValid = () => {
    type('Nombre completo', 'Ana Torres');
    type('Correo electrónico', 'Ana@Example.com');
    type('Contraseña', 'Secreta123');
    type('Confirmar contraseña', 'Secreta123');
    chooseLevel('medium');
  };
  const submit = async () => {
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const button = () => root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  return {
    root,
    register,
    login,
    control,
    chooseLevel,
    type,
    fillValid,
    submit,
    button,
    router: TestBed.inject(Router),
  };
}

const apiError = (status: number, message: string, errors: string[] = []): ApiError => ({
  status,
  message,
  errors,
});

describe('RegisterPage', () => {
  it('has the five fields, the level options and the button', async () => {
    const { root, control, button } = await setup();
    for (const label of [
      'Nombre completo',
      'Correo electrónico',
      'Contraseña',
      'Confirmar contraseña',
    ]) {
      expect(control(label)).toBeTruthy();
    }
    expect(root.querySelector('select')).toBeNull();
    expect(root.querySelector('fieldset legend')?.textContent?.trim()).toBe('Nivel de actividad');
    const cards = Array.from(root.querySelectorAll('fieldset label.ab-level-card')).map((c) =>
      c.querySelector('.ab-level-title')?.textContent?.trim(),
    );
    expect(cards).toEqual(['Bajo', 'Medio', 'Alto']);
    expect(root.querySelectorAll('fieldset input[type="radio"]')).toHaveLength(3);
    expect(root.textContent).not.toContain('no se envía a la API');
    expect(button().textContent?.trim()).toBe('Crear cuenta');
  });

  it('validates the fields before calling the API', async () => {
    const { root, register, type, submit } = await setup();
    await submit();
    expect(register).not.toHaveBeenCalled();
    // name, email, password, confirmation and level are required.
    expect(root.querySelectorAll('.invalid-feedback').length).toBe(5);

    type('Nombre completo', 'Ana 123');
    type('Contraseña', 'solo-letras');
    type('Confirmar contraseña', 'otra');
    await submit();
    const text = root.textContent ?? '';
    expect(text).toContain('El nombre solo admite letras y espacios simples.');
    expect(text).toContain('La contraseña debe incluir una letra y un número');
    expect(text).toContain('Las contraseñas no coinciden.');
    expect(register).not.toHaveBeenCalled();
  });

  it('selects the activity level with the radio cards', async () => {
    const { root, chooseLevel } = await setup();
    chooseLevel('high');
    expect(root.querySelector<HTMLInputElement>('input[value="high"]')!.checked).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[value="low"]')!.checked).toBe(false);
  });

  it('sends only name, email, password and healthLevel, then logs in and goes to /inicio', async () => {
    const { register, login, fillValid, submit, router } = await setup();
    register.mockReturnValue(of(created));
    login.mockResolvedValue();
    fillValid();
    await submit();
    expect(register).toHaveBeenCalledWith({
      name: 'Ana Torres',
      email: 'Ana@Example.com',
      password: 'Secreta123',
      healthLevel: 'medium',
    });
    expect(login).toHaveBeenCalledWith({ email: 'Ana@Example.com', password: 'Secreta123' });
    expect(router.url).toBe('/inicio');
  });

  it('marks the email as invalid on 409 and does not log in', async () => {
    const { root, register, login, control, fillValid, submit } = await setup();
    register.mockReturnValue(
      throwError(() => apiError(409, 'El correo electrónico ya está registrado')),
    );
    fillValid();
    await submit();
    expect(control('Correo electrónico').classList).toContain('is-invalid');
    expect(root.querySelector('.invalid-feedback')?.textContent).toContain(
      'El correo electrónico ya está registrado',
    );
    expect(login).not.toHaveBeenCalled();
  });

  it('places 400 messages in their fields', async () => {
    const { control, register, fillValid, submit } = await setup();
    register.mockReturnValue(
      throwError(() =>
        apiError(400, 'Datos inválidos', ['El nombre no es válido', 'La contraseña no es válida']),
      ),
    );
    fillValid();
    await submit();
    expect(control('Nombre completo').classList).toContain('is-invalid');
    expect(control('Contraseña').classList).toContain('is-invalid');
  });

  it('shows an alert-warning and disables the button on 429', async () => {
    const { root, register, fillValid, submit, button } = await setup();
    register.mockReturnValue(throwError(() => apiError(429, 'Demasiados registros. Espera.')));
    fillValid();
    await submit();
    expect(root.querySelector('.alert')?.classList).toContain('alert-warning');
    expect(button().disabled).toBe(true);
  });
});
