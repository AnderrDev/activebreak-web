import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ApiError, Role } from '@shared/models';
import { RolesApi } from '../../../shared-admin/data-access/roles.api';
import { RolesStore } from '../../data-access/roles.store';
import { restoreViewport, stubViewport } from '../../../shared-admin/testing/phone';
import RolesPage from './roles-page';

const roles: Role[] = [
  { id: 1, name: 'user', description: 'Usuario', active: true },
  { id: 2, name: 'admin', description: 'Administra', active: true },
  { id: 3, name: 'wellness_manager', description: 'Bienestar', active: true },
];

async function setup(
  create: ReturnType<typeof vi.fn> = vi.fn(() => of(roles[2])),
  confirmAnswer = true,
) {
  const confirm = vi.fn(() => Promise.resolve(confirmAnswer));
  const api = {
    list: vi.fn(() => of(roles)),
    create,
    update: vi.fn(() => of(roles[0])),
    delete: vi.fn(() => of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '', component: RolesPage }]),
      RolesStore,
      { provide: RolesApi, useValue: api },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
  const harness = await RouterTestingHarness.create('/');
  await harness.fixture.whenStable();
  harness.detectChanges();
  const root = harness.routeNativeElement as HTMLElement;
  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const rows = () => Array.from(root.querySelectorAll('tbody tr'));
  const click = async (element: Element | null | undefined) => {
    (element as HTMLElement).click();
    await settle();
  };
  const field = (label: string) => {
    const labelElement = Array.from(root.querySelectorAll('label')).find((item) =>
      item.textContent?.trim().startsWith(label),
    );
    return root.querySelector<HTMLInputElement>(`#${labelElement?.getAttribute('for')}`)!;
  };
  const dialog = () => root.querySelector('[role="dialog"]');
  const type = async (label: string, value: string) => {
    const element = field(label);
    element.value = value;
    element.dispatchEvent(new Event('input'));
    await settle();
  };
  const press = async (label: string) =>
    click(
      Array.from(root.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === label || button.ariaLabel === label,
      ),
    );
  return { api, confirm, root, rows, click, field, settle, harness, dialog, type, press };
}

describe('RolesPage', () => {
  it('marks system roles with «Sistema» and gives them no «Desactivar»', async () => {
    const { rows } = await setup();
    const [user, admin, custom] = rows();
    expect(user?.textContent).toContain('Sistema');
    expect(user?.textContent).not.toContain('Desactivar');
    expect(admin?.textContent).toContain('Sistema');
    expect(admin?.textContent).not.toContain('Desactivar');
    expect(custom?.textContent).toContain('Personalizado');
    expect(custom?.textContent).toContain('Desactivar');
  });

  it('disables the name and the switch of a system role, but not of a custom one', async () => {
    const { rows, click, field } = await setup();
    await click(rows()[1]?.querySelector('button'));
    expect(field('Nombre').disabled).toBe(true);
    expect(field('Activo').disabled).toBe(true);
    expect(field('Descripción').disabled).toBe(false);

    await click(rows()[2]?.querySelector('button'));
    expect(field('Nombre').disabled).toBe(false);
    expect(field('Activo').disabled).toBe(false);
  });

  it('shows the info alert about custom roles', async () => {
    const { root } = await setup();
    expect(root.querySelector('.alert-info')?.textContent).toContain('se comporta');
  });

  it('rejects a name with uppercase or accents before calling the API', async () => {
    const { api, root, field, settle, press } = await setup();
    await press('Nuevo rol');
    const name = field('Nombre');
    name.value = 'Gestor Bienestar';
    name.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(api.create).not.toHaveBeenCalled();
    expect(root.querySelector('.invalid-feedback')?.textContent).toContain('guion bajo');
  });

  it('creates a role and shows the 409 of a repeated name unchanged', async () => {
    const taken: ApiError = { status: 409, message: 'Ya existe un rol con ese nombre', errors: [] };
    const { root, field, settle, press } = await setup(vi.fn(() => throwError(() => taken)));
    await press('Nuevo rol');
    const name = field('Nombre');
    name.value = 'wellness_manager';
    name.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(root.querySelector('.alert-warning')?.textContent).toContain(
      'Ya existe un rol con ese nombre',
    );
  });
});

describe('RolesPage form modal (desktop)', () => {
  it('gives the table the full width and renders no form until a modal is opened', async () => {
    const { root, dialog } = await setup();
    expect(root.querySelector('.col-lg-8, .col-lg-4')).toBeNull();
    expect(root.querySelector('form')).toBeNull();
    expect(dialog()).toBeNull();
  });

  it('«Nuevo rol» opens the modal with a subtitle and the actions in the footer', async () => {
    const { dialog, press } = await setup();
    await press('Nuevo rol');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Nuevo rol');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toContain(
      'Define el nombre',
    );
    expect(
      Array.from(dialog()?.querySelectorAll('.ab-sheet-footer button') ?? []).map((b) =>
        b.textContent?.trim(),
      ),
    ).toEqual(['Guardar rol', 'Cancelar']);
  });

  it('«Editar» opens the modal in edit mode with the role as subtitle', async () => {
    const { dialog, rows, click, field } = await setup();
    await click(rows()[2]?.querySelector('button'));
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Editar rol');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toBe(
      'wellness_manager · Rol personalizado',
    );
    expect(field('Nombre').value).toBe('wellness_manager');
  });

  it('closes the modal after a successful save', async () => {
    const ok = await setup();
    await ok.press('Nuevo rol');
    await ok.type('Nombre', 'gestor_bienestar');
    await ok.press('Guardar rol');
    expect(ok.api.create).toHaveBeenCalled();
    expect(ok.dialog()).toBeNull();
  });

  it('keeps the modal open with the error when the API refuses the save', async () => {
    const taken: ApiError = { status: 409, message: 'Ya existe un rol con ese nombre', errors: [] };
    const { dialog, type, press } = await setup(vi.fn(() => throwError(() => taken)));
    await press('Nuevo rol');
    await type('Nombre', 'wellness_manager');
    await press('Guardar rol');
    expect(dialog()).not.toBeNull();
    expect(dialog()?.textContent).toContain('Ya existe un rol con ese nombre');
  });

  it('asks before discarding a dirty form and keeps the modal open on «no»', async () => {
    const { dialog, confirm, type, press } = await setup(undefined, false);
    await press('Nuevo rol');
    await type('Nombre', 'gestor');
    await press('Cancelar');
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: '¿Descartar los cambios?', confirmLabel: 'Descartar' }),
    );
    expect(dialog()).not.toBeNull();
  });

  it('discards when confirmed, and a pristine form closes without asking', async () => {
    const dirty = await setup();
    await dirty.press('Nuevo rol');
    await dirty.type('Nombre', 'gestor');
    await dirty.press('Cancelar');
    expect(dirty.confirm).toHaveBeenCalledTimes(1);
    expect(dirty.dialog()).toBeNull();
  });

  it('closes a pristine form without asking and ignores a backdrop click', async () => {
    const { dialog, confirm, root, settle, press } = await setup();
    await press('Nuevo rol');
    root.querySelector<HTMLElement>('.ab-sheet-backdrop')?.click();
    await settle();
    expect(dialog()).not.toBeNull();
    await press('Cancelar');
    expect(confirm).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });
});

describe('RolesPage on a phone', () => {
  beforeEach(() => stubViewport(true));
  afterEach(() => {
    restoreViewport();
    document.querySelectorAll('.dropdown-menu').forEach((menu) => menu.remove());
  });

  it('lists cards with a «⋯» menu instead of inline buttons', async () => {
    const { root } = await setup();
    const cards = Array.from(root.querySelectorAll('ab-admin-card'));
    expect(cards).toHaveLength(3);
    expect(cards[0].textContent).toContain('Sistema');
    expect(cards[2].textContent).toContain('Personalizado');
    expect(
      cards[2].querySelector('button[aria-label="Más acciones del rol wellness_manager"]'),
    ).not.toBeNull();
    expect(root.querySelector('ab-admin-card .btn-outline-danger')).toBeNull();
  });

  it('opens the form as a bottom sheet from «Nuevo» and closes it with Cancelar', async () => {
    const { root, click, settle } = await setup();
    expect(root.querySelector('ab-bottom-sheet [role="dialog"]')).toBeNull();
    await click(root.querySelector('button[aria-label="Nuevo rol"]'));
    const dialog = root.querySelector('ab-bottom-sheet [role="dialog"]');
    expect(dialog?.textContent).toContain('Nuevo rol');
    expect(dialog?.querySelector('input[formControlName="name"]')).not.toBeNull();
    const cancel = Array.from(dialog?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent?.trim() === 'Cancelar',
    );
    await click(cancel);
    await settle();
    expect(root.querySelector('ab-bottom-sheet [role="dialog"]')).toBeNull();
  });

  it('gives a custom role «Editar» and «Desactivar» in its menu, and a system role only «Editar»', async () => {
    const { root, click } = await setup();
    await click(root.querySelector('button[aria-label="Más acciones del rol wellness_manager"]'));
    const labels = () =>
      Array.from(
        document
          .querySelectorAll('.dropdown-menu.show')
          .item(document.querySelectorAll('.dropdown-menu.show').length - 1)
          .querySelectorAll('.dropdown-item'),
      ).map((item) => item.textContent?.trim());
    expect(labels()).toEqual(['Editar', 'Desactivar']);
    await click(root.querySelector('button[aria-label="Más acciones del rol admin"]'));
    expect(labels()).toEqual(['Editar']);
  });
});
