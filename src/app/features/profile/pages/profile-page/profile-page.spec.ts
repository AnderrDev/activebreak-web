import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { UsersApi } from '@core/auth/users.api';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ApiError, User } from '@shared/models';
import { ProfileStore } from '../../data-access/profile.store';
import ProfilePage, { initialsOf } from './profile-page';

const user: User = {
  id: 7,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'medium',
  active: true,
};

async function setup(
  options: { update?: ReturnType<typeof vi.fn>; confirmed?: boolean; user?: User } = {},
) {
  const api = {
    get: vi.fn(() => of(options.user ?? user)),
    update: options.update ?? vi.fn(() => of(user)),
    delete: vi.fn(() => of(undefined)),
  };
  const session = { userId: signal(7), setUser: vi.fn(), logout: vi.fn() };
  const confirm = vi.fn(() => Promise.resolve(options.confirmed ?? true));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '', component: ProfilePage }]),
      ProfileStore,
      { provide: UsersApi, useValue: api },
      { provide: SessionStore, useValue: session },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
  const harness = await RouterTestingHarness.create('/');
  await harness.fixture.whenStable();
  harness.detectChanges();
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
  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const submit = async () => {
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  return { api, session, confirm, root, control, type, submit, settle };
}

describe('ProfilePage', () => {
  it('fills the form with the loaded user', async () => {
    const { control, root } = await setup();
    expect(control('Nombre completo').value).toBe('Ana Torres');
    expect(control('Correo electrónico').value).toBe('ana@example.com');
    expect(root.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.value).toBe(
      'medium',
    );
  });

  it('does not call the API when nothing changed', async () => {
    const { api, submit } = await setup();
    await submit();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('sends only the changed field and refreshes the session user', async () => {
    const updated = { ...user, healthLevel: 'high' as const };
    const { api, session, root, submit } = await setup({ update: vi.fn(() => of(updated)) });
    root.querySelector<HTMLInputElement>('input[type="radio"][value="high"]')!.click();
    await submit();
    expect(api.update).toHaveBeenCalledWith(7, { healthLevel: 'high' });
    expect(session.setUser).toHaveBeenCalledWith(updated);
  });

  it('marks the email field on a 409 and keeps the message', async () => {
    const conflict: ApiError = {
      status: 409,
      message: 'El correo electrónico ya está registrado',
      errors: [],
    };
    const { root, type, submit } = await setup({ update: vi.fn(() => throwError(() => conflict)) });
    type('Correo electrónico', 'otro@example.com');
    await submit();
    expect(root.querySelector('.invalid-feedback')?.textContent).toContain(
      'El correo electrónico ya está registrado',
    );
    expect(root.querySelector('.alert-warning')).toBeNull();
  });

  it('warns that the token keeps the old email after changing it', async () => {
    const { root, type, submit } = await setup({
      update: vi.fn(() => of({ ...user, email: 'nuevo@example.com' })),
    });
    type('Correo electrónico', 'nuevo@example.com');
    await submit();
    expect(root.textContent).toContain('conserva el correo anterior');
  });

  it('requires the confirmation when a new password is typed', async () => {
    const { api, root, type, submit } = await setup();
    type('Nueva contraseña', 'Secreta123');
    await submit();
    expect(api.update).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Este campo es obligatorio.');
  });

  it('shows only «Asignada» / «Sin organización» for the organization', async () => {
    const without = await setup();
    expect(without.root.textContent).toContain('Sin organización');
    TestBed.resetTestingModule();
    const withOrg = await setup({ user: { ...user, organizationId: 3 } });
    expect(withOrg.root.textContent).toContain('Asignada');
  });

  it('deactivates the account after confirming and logs out', async () => {
    const { api, session, root, settle } = await setup();
    const button = Array.from(root.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === 'Desactivar cuenta',
    )!;
    button.click();
    await settle();
    await vi.waitFor(() => expect(session.logout).toHaveBeenCalled());
    expect(api.delete).toHaveBeenCalledWith(7);
  });

  it('does nothing when the confirmation is rejected', async () => {
    const { api, session, root, settle } = await setup({ confirmed: false });
    Array.from(root.querySelectorAll('button'))
      .find((item) => item.textContent?.trim() === 'Desactivar cuenta')!
      .click();
    await settle();
    expect(api.delete).not.toHaveBeenCalled();
    expect(session.logout).not.toHaveBeenCalled();
  });
});

describe('ProfilePage on a phone', () => {
  const stickyBar = (root: HTMLElement) => root.querySelector('ab-sticky-action-bar');

  it('has the activity level as three radio cards in a fieldset', async () => {
    const { root } = await setup();
    expect(root.querySelector('select')).toBeNull();
    expect(root.querySelector('fieldset legend')?.textContent?.trim()).toBe('Nivel de actividad');
    expect(root.querySelectorAll('fieldset input[type="radio"]')).toHaveLength(3);
  });

  it('uses the new copy and drops the jargon', async () => {
    const { root } = await setup();
    const text = root.textContent ?? '';
    expect(text).toContain('Tu empresa la asigna un administrador.');
    expect(text).not.toContain('No hace falta la contraseña actual');
    expect(text).not.toContain('solo lo ve un administrador');
  });

  it('keeps one visually hidden h1 for phones and hides the visible one there', async () => {
    const { root } = await setup();
    expect(root.querySelector('h1.visually-hidden.d-sm-none')?.textContent).toBe('Mi perfil');
    expect(root.querySelector('ab-page-header')?.classList).toContain('d-none');
  });

  it('shows the sticky save bar only while the form is dirty', async () => {
    const { root, type, settle } = await setup();
    expect(stickyBar(root)).toBeNull();
    type('Nombre completo', 'Ana María Torres');
    await settle();
    expect(stickyBar(root)?.querySelector('button[type="submit"]')?.textContent?.trim()).toBe(
      'Guardar cambios',
    );
    type('Nombre completo', 'Ana Torres');
    await settle();
    expect(stickyBar(root)).toBeNull();
  });

  it('collapses «Cambiar contraseña» and opens it from the row', async () => {
    const { root, settle } = await setup();
    const row = root.querySelector<HTMLButtonElement>(
      'button[aria-controls="profile-password-panel"]',
    )!;
    const panel = root.querySelector('#profile-password-panel')!;
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(panel.classList).toContain('d-none');
    row.click();
    await settle();
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(panel.classList).not.toContain('d-none');
  });

  it('opens the password section when it has a validation error on save', async () => {
    const { root, type, submit } = await setup();
    type('Nueva contraseña', 'Secreta123');
    await submit();
    expect(root.querySelector('#profile-password-panel')!.classList).not.toContain('d-none');
  });

  it('«Cerrar sesión» uses the session logout', async () => {
    const { root, session } = await setup();
    const button = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cerrar sesión',
    )!;
    button.click();
    expect(session.logout).toHaveBeenCalled();
  });
});

describe('initialsOf', () => {
  it('uses the first letter of the first two words', () => {
    expect(initialsOf('Ana Torres')).toBe('AT');
    expect(initialsOf('ana maría torres')).toBe('AM');
    expect(initialsOf('')).toBe('');
  });
});
