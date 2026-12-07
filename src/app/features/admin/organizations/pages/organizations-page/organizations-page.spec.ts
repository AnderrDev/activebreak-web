import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ApiError, Organization, User } from '@shared/models';
import { AdminUsersApi } from '../../../shared-admin/data-access/admin-users.api';
import { OrganizationsApi } from '../../../shared-admin/data-access/organizations.api';
import { OrganizationsStore } from '../../data-access/organizations.store';
import OrganizationsPage from './organizations-page';

const orgs: Organization[] = [
  { id: 1, name: 'Acme Colombia', taxId: '900123456-8', sector: 'Tecnologia', active: true },
];
const member = (id: number, active: boolean): User => ({
  id,
  name: 'Ana Torres',
  email: `u${id}@example.com`,
  roleId: 1,
  role: 'user',
  healthLevel: 'low',
  active,
  organizationId: 1,
});

async function setup(
  create: ReturnType<typeof vi.fn> = vi.fn(() => of(orgs[0])),
  confirmAnswer = true,
) {
  const confirm = vi.fn(() => Promise.resolve(confirmAnswer));
  const api = {
    list: vi.fn(() => of(orgs)),
    create,
    update: vi.fn(() => of(orgs[0])),
    delete: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '', component: OrganizationsPage }]),
      OrganizationsStore,
      { provide: OrganizationsApi, useValue: api },
      {
        provide: AdminUsersApi,
        useValue: { list: () => of([member(1, true), member(2, true), member(3, false)]) },
      },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
  const harness = await RouterTestingHarness.create('/');
  await harness.fixture.whenStable();
  harness.detectChanges();
  const root = harness.routeNativeElement as HTMLElement;
  const field = (label: string) => {
    const labelElement = Array.from(root.querySelectorAll('label')).find((item) =>
      item.textContent?.trim().startsWith(label),
    );
    return root.querySelector<HTMLInputElement>(`#${labelElement?.getAttribute('for')}`)!;
  };
  const type = (label: string, value: string) => {
    const element = field(label);
    element.value = value;
    element.dispatchEvent(new Event('input'));
  };
  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const press = async (label: string) => {
    Array.from(root.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === label || button.ariaLabel === label)
      ?.click();
    await settle();
  };
  const dialog = () => root.querySelector('[role="dialog"]');
  const submit = async () => {
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  return { api, confirm, root, type, submit, press, dialog, settle };
}

describe('OrganizationsPage', () => {
  it('counts the active users of each organization in the «Usuarios» column', async () => {
    const { root } = await setup();
    const cells = root.querySelectorAll('tbody tr:first-child td');
    expect(cells[3]?.textContent?.trim()).toBe('2');
  });

  it('blocks a NIT with a wrong check digit before calling the API', async () => {
    const { api, root, type, submit, press } = await setup();
    await press('Nueva organización');
    type('Nombre', 'Colegio Andino');
    type('NIT', '900123456-1');
    await submit();
    expect(api.create).not.toHaveBeenCalled();
    expect(root.querySelector('.invalid-feedback')?.textContent).toContain(
      'dígito de verificación',
    );
  });

  it('shows the 409 of a repeated NIT unchanged in a warning', async () => {
    const taken: ApiError = {
      status: 409,
      message: 'Ya existe una organización con ese NIT',
      errors: [],
    };
    const { root, type, submit, press } = await setup(vi.fn(() => throwError(() => taken)));
    await press('Nueva organización');
    type('Nombre', 'Colegio Andino');
    type('NIT', '900123456-8');
    await submit();
    expect(root.querySelector('.alert-warning')?.textContent).toContain(
      'Ya existe una organización con ese NIT',
    );
  });
});

describe('OrganizationsPage form modal (desktop)', () => {
  it('gives the table the full width and renders no form until a modal is opened', async () => {
    const { root, dialog } = await setup();
    expect(root.querySelector('.col-lg-8, .col-lg-4')).toBeNull();
    expect(root.querySelector('form')).toBeNull();
    expect(dialog()).toBeNull();
  });

  it('«Nueva organización» opens the modal with its subtitle and footer actions', async () => {
    const { dialog, press } = await setup();
    await press('Nueva organización');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Nueva organización');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toContain('con su NIT');
    expect(
      Array.from(dialog()?.querySelectorAll('.ab-sheet-footer button') ?? []).map((b) =>
        b.textContent?.trim(),
      ),
    ).toEqual(['Guardar organización', 'Cancelar']);
  });

  it('«Editar» opens the modal with the organization filled in', async () => {
    const { dialog, press } = await setup();
    await press('Editar Acme Colombia');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Editar organización');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toBe(
      'Acme Colombia · NIT 900123456-8',
    );
    expect(dialog()?.querySelector<HTMLInputElement>('input[formControlName="taxId"]')?.value).toBe(
      '900123456-8',
    );
  });

  it('closes the modal after a successful save', async () => {
    const { api, dialog, type, press } = await setup();
    await press('Nueva organización');
    type('Nombre', 'Colegio Andino');
    type('NIT', '900123456-8');
    await press('Guardar organización');
    expect(api.create).toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('keeps the modal open with the error when the API refuses the save', async () => {
    const taken: ApiError = { status: 409, message: 'Ya existe una organización', errors: [] };
    const { dialog, type, press } = await setup(vi.fn(() => throwError(() => taken)));
    await press('Nueva organización');
    type('Nombre', 'Colegio Andino');
    type('NIT', '900123456-8');
    await press('Guardar organización');
    expect(dialog()).not.toBeNull();
    expect(dialog()?.textContent).toContain('Ya existe una organización');
  });

  it('asks before discarding a dirty form and keeps the modal open on «no»', async () => {
    const { dialog, confirm, type, press } = await setup(undefined, false);
    await press('Nueva organización');
    type('Nombre', 'Colegio Andino');
    await press('Cancelar');
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: '¿Descartar los cambios?', confirmLabel: 'Descartar' }),
    );
    expect(dialog()).not.toBeNull();
  });

  it('discards a dirty form once confirmed', async () => {
    const { dialog, confirm, type, press } = await setup();
    await press('Nueva organización');
    type('Nombre', 'Colegio Andino');
    await press('Cerrar');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it('closes a pristine form without asking and ignores a backdrop click', async () => {
    const { dialog, confirm, root, settle, press } = await setup();
    await press('Nueva organización');
    root.querySelector<HTMLElement>('.ab-sheet-backdrop')?.click();
    await settle();
    expect(dialog()).not.toBeNull();
    await press('Cancelar');
    expect(confirm).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });
});
