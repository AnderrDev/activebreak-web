import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { UsersApi } from '@core/auth/users.api';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { Organization, Role, User } from '@shared/models';
import { AdminUsersApi } from '../../../shared-admin/data-access/admin-users.api';
import { OrganizationsApi } from '../../../shared-admin/data-access/organizations.api';
import { RolesApi } from '../../../shared-admin/data-access/roles.api';
import { restoreViewport, stubViewport } from '../../../shared-admin/testing/phone';
import { UsersStore } from '../../data-access/users.store';
import UsersPage from './users-page';

const user = (id: number, over: Partial<User> = {}): User => ({
  id,
  name: `Usuario ${id}`,
  email: `u${id}@example.com`,
  roleId: 1,
  role: 'user',
  healthLevel: 'low',
  active: true,
  ...over,
});
const roles: Role[] = [{ id: 1, name: 'user', active: true }];
const organizations: Organization[] = [{ id: 1, name: 'Acme', taxId: '900123456-8', active: true }];

function setup(confirmAnswer = true) {
  const update = vi.fn(() => of(user(1)));
  const confirm = vi.fn(() => Promise.resolve(confirmAnswer));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      UsersStore,
      {
        provide: AdminUsersApi,
        useValue: { list: () => of([user(1), user(2, { active: false })]) },
      },
      { provide: UsersApi, useValue: { update } },
      { provide: RolesApi, useValue: { list: () => of(roles) } },
      { provide: OrganizationsApi, useValue: { list: () => of(organizations) } },
      { provide: SessionStore, useValue: { userId: () => 99 } },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
  const fixture = TestBed.createComponent(UsersPage);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const dialog = () => element.querySelector('[role="dialog"]');
  const press = async (label: string) => {
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === label || button.ariaLabel === label)
      ?.click();
    await settle();
  };
  const select = async (label: string, value: string) => {
    const select = dialog()?.querySelector<HTMLSelectElement>(`select[formControlName="${label}"]`);
    select!.value = value;
    select!.dispatchEvent(new Event('change'));
    await settle();
  };
  return { element, settle, update, confirm, dialog, press, select };
}

describe('UsersPage', () => {
  afterEach(() => {
    restoreViewport();
    document.querySelectorAll('.dropdown-menu').forEach((menu) => menu.remove());
  });

  describe('form modal (desktop)', () => {
    beforeEach(() => stubViewport(false));

    it('keeps the table at full width with no form column and no dialog until «Editar»', async () => {
      const { element, settle, dialog } = setup();
      await settle();
      expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
      expect(element.querySelector('#users-only-active')).not.toBeNull();
      expect(element.querySelector('.col-lg-8, .col-lg-4')).toBeNull();
      expect(dialog()).toBeNull();
    });

    it('«Editar» opens the modal with the name and email as subtitle and the footer actions', async () => {
      const { settle, dialog, press } = setup();
      await settle();
      await press('Editar a Usuario 1');
      expect(dialog()?.querySelector('h2')?.textContent).toBe('Editar usuario');
      expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toBe(
        'Usuario 1 · u1@example.com',
      );
      expect(
        Array.from(dialog()?.querySelectorAll('.ab-sheet-footer button') ?? []).map((b) =>
          b.textContent?.trim(),
        ),
      ).toEqual(['Guardar cambios', 'Cancelar']);
    });

    it('closes the modal after a successful save', async () => {
      const { settle, dialog, press, select, update } = setup();
      await settle();
      await press('Editar a Usuario 1');
      await select('organizationId', '1: 1');
      await press('Guardar cambios');
      expect(update).toHaveBeenCalledWith(1, { organizationId: 1 });
      expect(dialog()).toBeNull();
    });

    it('keeps the modal open with the error when the API refuses the save', async () => {
      const { settle, dialog, press, select, update } = setup();
      update.mockReturnValue(
        throwError(() => ({ status: 409, message: 'No se puede cambiar el rol', errors: [] })),
      );
      await settle();
      await press('Editar a Usuario 1');
      await select('organizationId', '1: 1');
      await press('Guardar cambios');
      expect(dialog()).not.toBeNull();
      expect(dialog()?.textContent).toContain('No se puede cambiar el rol');
    });

    it('asks before discarding a dirty form and keeps the modal open on «no»', async () => {
      const { settle, dialog, press, select, confirm } = setup(false);
      await settle();
      await press('Editar a Usuario 1');
      await select('organizationId', '1: 1');
      await press('Cancelar');
      expect(confirm).toHaveBeenCalledWith(
        expect.objectContaining({ title: '¿Descartar los cambios?', confirmLabel: 'Descartar' }),
      );
      expect(dialog()).not.toBeNull();
    });

    it('discards a dirty form once confirmed; a pristine one closes without asking', async () => {
      const dirty = setup();
      await dirty.settle();
      await dirty.press('Editar a Usuario 1');
      await dirty.select('organizationId', '1: 1');
      await dirty.press('Cerrar');
      expect(dirty.confirm).toHaveBeenCalledTimes(1);
      expect(dirty.dialog()).toBeNull();
    });

    it('closes a pristine form without asking and ignores a backdrop click', async () => {
      const { element, settle, dialog, press, confirm } = setup();
      await settle();
      await press('Editar a Usuario 1');
      element.querySelector<HTMLElement>('.ab-sheet-backdrop')?.click();
      await settle();
      expect(dialog()).not.toBeNull();
      await press('Cancelar');
      expect(confirm).not.toHaveBeenCalled();
      expect(dialog()).toBeNull();
    });
  });

  describe('on a phone', () => {
    beforeEach(() => stubViewport(true));

    it('shows the count, the status chips and one card per user with initials', async () => {
      const { element, settle } = setup();
      await settle();
      expect(element.textContent).toContain('2 usuarios');
      const cards = element.querySelectorAll('ab-admin-card');
      expect(cards).toHaveLength(2);
      expect(cards[0].querySelector('.ab-admin-card-avatar')?.textContent).toBe('U1');
      const chips = Array.from(element.querySelectorAll('ab-filter-chips [role="radio"]')).map(
        (chip) => chip.textContent?.trim(),
      );
      expect(chips).toEqual(['Todos', 'Activos', 'Inactivos']);
    });

    it('«Inactivos» keeps only the inactive users', async () => {
      const { element, settle } = setup();
      await settle();
      const inactive = Array.from(
        element.querySelectorAll<HTMLElement>('ab-filter-chips [role="radio"]'),
      ).find((chip) => chip.textContent?.trim() === 'Inactivos');
      inactive?.click();
      await settle();
      const cards = element.querySelectorAll('ab-admin-card');
      expect(cards).toHaveLength(1);
      expect(cards[0].textContent).toContain('Usuario 2');
      expect(element.textContent).toContain('1 usuario');
    });

    it('«Editar» in the row menu opens the edit sheet and «Desactivar» calls the API', async () => {
      const { element, settle, update } = setup();
      await settle();
      element
        .querySelector<HTMLButtonElement>('button[aria-label="Más acciones de Usuario 1"]')
        ?.click();
      await settle();
      const items = Array.from(
        document.querySelectorAll<HTMLElement>('.dropdown-menu.show .dropdown-item'),
      );
      expect(items.map((item) => item.textContent?.trim())).toEqual(['Editar', 'Desactivar']);

      items[0].click();
      await settle();
      expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Editar usuario');

      items[1].click();
      await settle();
      expect(update).toHaveBeenCalledWith(1, { active: false });
    });
  });
});
