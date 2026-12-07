import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { BreakVideoApi } from '@shared/data-access/break-video.api';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { BreaksAdminApi } from '../../data-access/breaks-admin.api';
import { BreaksAdminStore } from '../../data-access/breaks-admin.store';
import { restoreViewport, stubViewport } from '../../../shared-admin/testing/phone';
import BreaksAdminPage from './breaks-page';

function setup(confirmAnswer = true) {
  const saved = of({ success: true as const, message: 'Pausa guardada', data: { id: 7 } });
  const api = {
    create: vi.fn(() => saved),
    update: vi.fn(() => saved),
    deactivate: vi.fn(),
    uploadVideo: vi.fn(() => of()),
    retireVideo: vi.fn(() => of({ success: true as const, message: 'Hecho', data: null })),
  };
  const confirm = { confirm: vi.fn(() => Promise.resolve(confirmAnswer)) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      BreaksAdminStore,
      { provide: BreaksAdminApi, useValue: api },
      { provide: BreakVideoApi, useValue: { get: () => of() } },
      { provide: ConfirmDialog, useValue: confirm },
      {
        provide: CatalogApi,
        useValue: {
          categories: () =>
            of([
              { id: 1, name: 'Cuello', active: true },
              { id: 2, name: 'Espalda', active: false },
            ]),
          allBreaks: () =>
            of([
              {
                id: 1,
                name: 'Giro',
                durationMinutes: 3,
                intensity: 'low',
                categoryId: 1,
                active: true,
                hasVideo: true,
              },
              {
                id: 2,
                name: 'Salto',
                durationMinutes: 4,
                intensity: 'high',
                categoryId: 2,
                active: false,
                hasVideo: false,
              },
            ]),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(BreaksAdminPage);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const dialog = () => element.querySelector('[role="dialog"]');
  const press = async (label: string): Promise<void> => {
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === label || button.ariaLabel === label)
      ?.click();
    await settle();
  };
  const type = async (selector: string, value: string): Promise<void> => {
    const input = dialog()?.querySelector<HTMLInputElement>(selector);
    input!.value = value;
    input!.dispatchEvent(new Event('input'));
    await settle();
  };
  return { fixture, api, confirm, settle, element, dialog, press, type };
}

describe('BreaksAdminPage', () => {
  it('lists every break with category, duration, intensity, video and status', async () => {
    const { settle, element } = setup();
    await settle();
    const rows = Array.from(element.querySelectorAll('table tbody tr')).map(
      (row) => row.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    );
    expect(rows[0]).toContain('Giro');
    expect(rows[0]).toContain('Cuello');
    expect(rows[0]).toContain('3 min');
    expect(rows[0]).toContain('Baja');
    expect(rows[0]).toContain('Con video');
    expect(rows[1]).toContain('Sin video');
    expect(rows[1]).toContain('Inactivo');
  });

  it('the category select lists only active categories', async () => {
    const { settle, element, press } = setup();
    await settle();
    await press('Nueva pausa');
    const options = Array.from(element.querySelectorAll('select option')).map((o) =>
      o.textContent?.trim(),
    );
    expect(options).toContain('Cuello');
    expect(options).not.toContain('Espalda');
  });

  it('a new break shows the video zone disabled until it is saved', async () => {
    const { settle, element, press } = setup();
    await settle();
    await press('Nueva pausa');
    expect(element.querySelector<HTMLInputElement>('input[type="file"]')?.disabled).toBe(true);
    expect(element.textContent).not.toContain('Retirar video');
  });

  it('editing a break with video enables the zone and shows «Retirar video»', async () => {
    const { settle, element } = setup();
    await settle();
    element.querySelector<HTMLButtonElement>('button[aria-label="Editar Giro"]')?.click();
    await settle();
    expect(element.querySelector<HTMLInputElement>('input[type="file"]')?.disabled).toBe(false);
    expect(element.textContent).toContain('Retirar video');
  });

  it('retiring the video asks for confirmation first', async () => {
    const { settle, element, api, confirm } = setup(false);
    await settle();
    element.querySelector<HTMLButtonElement>('button[aria-label="Editar Giro"]')?.click();
    await settle();
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Retirar video'))
      ?.click();
    await settle();
    expect(confirm.confirm).toHaveBeenCalledTimes(1);
    expect(api.retireVideo).not.toHaveBeenCalled();
  });

  it('retires the video once confirmed', async () => {
    const { settle, element, api } = setup(true);
    await settle();
    element.querySelector<HTMLButtonElement>('button[aria-label="Editar Giro"]')?.click();
    await settle();
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Retirar video'))
      ?.click();
    await settle();
    expect(api.retireVideo).toHaveBeenCalledWith(1);
  });

  it('does not submit an invalid form', async () => {
    const { settle, element, api, press } = setup();
    await settle();
    await press('Nueva pausa');
    await press('Guardar pausa');
    expect(api.create).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Este campo es obligatorio.');
  });
});

describe('BreaksAdminPage form modal (desktop)', () => {
  it('gives the table the full width and renders no form until a modal is opened', async () => {
    const { settle, element, dialog } = setup();
    await settle();
    expect(element.querySelector('.col-lg-8, .col-lg-4')).toBeNull();
    expect(element.querySelector('ab-break-form')).toBeNull();
    expect(dialog()).toBeNull();
  });

  it('«Editar» opens a wide modal with the form and the video side by side', async () => {
    const { settle, dialog, press } = setup();
    await settle();
    await press('Editar Giro');
    expect(dialog()?.getAttribute('data-size')).toBe('xl');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Editar pausa');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toBe('Cuello · 3 min');
    const columns = dialog()?.querySelectorAll('.ab-sheet-body > .row > [class*="col-"]');
    expect(columns).toHaveLength(2);
    expect(columns?.[0].querySelector('form#break-form')).not.toBeNull();
    expect(columns?.[1].querySelector('ab-break-video-panel')).not.toBeNull();
    expect(
      Array.from(dialog()?.querySelectorAll('.ab-sheet-footer button') ?? []).map((b) =>
        b.textContent?.trim(),
      ),
    ).toEqual(['Guardar pausa', 'Cancelar']);
  });

  it('«Nueva pausa» opens an empty form with a hint about the video', async () => {
    const { settle, dialog, press } = setup();
    await settle();
    await press('Nueva pausa');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Nueva pausa');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toContain(
      'El video se sube',
    );
    expect(dialog()?.querySelector<HTMLInputElement>('input[formControlName="name"]')?.value).toBe(
      '',
    );
  });

  it('closes the modal after saving an edit', async () => {
    const { settle, dialog, press, type, api } = setup();
    await settle();
    await press('Editar Giro');
    await type('input[formControlName="name"]', 'Giro lento');
    await press('Guardar pausa');
    expect(api.update).toHaveBeenCalledWith(1, { name: 'Giro lento' });
    expect(dialog()).toBeNull();
  });

  it('keeps the modal open after saving a new break so its video can be uploaded', async () => {
    const { settle, dialog, press, type, api } = setup();
    await settle();
    await press('Nueva pausa');
    await type('input[formControlName="name"]', 'Torsión');
    await type('input[formControlName="durationMinutes"]', '5');
    const category = dialog()?.querySelector<HTMLSelectElement>(
      'select[formControlName="categoryId"]',
    );
    category!.value = category!.options[1].value;
    category!.dispatchEvent(new Event('change'));
    await press('Guardar pausa');
    expect(api.create).toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
  });

  it('keeps the modal open with the error when the API refuses the save', async () => {
    const { settle, dialog, press, type, api } = setup();
    api.update.mockReturnValue(
      throwError(() => ({
        status: 409,
        message: 'Ya existe una pausa con ese nombre',
        errors: [],
      })),
    );
    await settle();
    await press('Editar Giro');
    await type('input[formControlName="name"]', 'Salto');
    await press('Guardar pausa');
    expect(dialog()).not.toBeNull();
    expect(dialog()?.textContent).toContain('Ya existe una pausa con ese nombre');
  });

  it('asks before discarding a dirty form and keeps the modal open on «no»', async () => {
    const { settle, dialog, press, type, confirm } = setup(false);
    await settle();
    await press('Editar Giro');
    await type('input[formControlName="name"]', 'Giro lento');
    await press('Cancelar');
    expect(confirm.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: '¿Descartar los cambios?', confirmLabel: 'Descartar' }),
    );
    expect(dialog()).not.toBeNull();
  });

  it('discards a dirty form once confirmed and reopens empty', async () => {
    const { settle, dialog, press, type, confirm } = setup(true);
    await settle();
    await press('Editar Giro');
    await type('input[formControlName="name"]', 'Giro lento');
    await press('Cerrar');
    expect(confirm.confirm).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
    await press('Nueva pausa');
    expect(dialog()?.querySelector<HTMLInputElement>('input[formControlName="name"]')?.value).toBe(
      '',
    );
  });

  it('closes a pristine form without asking and ignores a backdrop click', async () => {
    const { settle, element, dialog, press, confirm } = setup();
    await settle();
    await press('Editar Giro');
    element.querySelector<HTMLElement>('.ab-sheet-backdrop')?.click();
    await settle();
    expect(dialog()).not.toBeNull();
    await press('Cancelar');
    expect(confirm.confirm).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });
});

describe('BreaksAdminPage on a phone', () => {
  beforeEach(() => stubViewport(true));
  afterEach(() => {
    restoreViewport();
    document.querySelectorAll('.dropdown-menu').forEach((menu) => menu.remove());
  });

  it('lists cards with the video badge and offers «Retirar» / «Reactivar» in the menu', async () => {
    const { settle, element } = setup();
    await settle();
    const cards = Array.from(element.querySelectorAll('ab-admin-card'));
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Con video');
    expect(cards[1].textContent).toContain('Sin video');
    const labelsOf = async (name: string) => {
      element
        .querySelector<HTMLButtonElement>(`button[aria-label="Más acciones de ${name}"]`)
        ?.click();
      await settle();
      return Array.from(
        document
          .querySelectorAll('.dropdown-menu.show')
          .item(document.querySelectorAll('.dropdown-menu.show').length - 1)
          .querySelectorAll('.dropdown-item'),
      ).map((item) => item.textContent?.trim());
    };
    expect(await labelsOf('Giro')).toEqual(['Editar', 'Retirar']);
    document.querySelector<HTMLElement>('.dropdown-menu.show .dropdown-item')?.click();
    await settle();
    expect(await labelsOf('Salto')).toEqual(['Editar', 'Reactivar']);
  });

  it('opens the form with the video zone in a sheet when a break is edited, and from «Nuevo»', async () => {
    const { settle, element } = setup();
    await settle();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    element.querySelector<HTMLButtonElement>('button[aria-label="Más acciones de Giro"]')?.click();
    await settle();
    document.querySelector<HTMLElement>('.dropdown-menu.show .dropdown-item')?.click();
    await settle();
    const dialog = element.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Editar pausa');
    expect(dialog?.querySelector<HTMLInputElement>('input[type="file"]')?.disabled).toBe(false);
    expect(dialog?.textContent).toContain('Retirar video');

    element.querySelector<HTMLButtonElement>('button[aria-label="Cerrar"]')?.click();
    await settle();
    expect(element.querySelector('[role="dialog"]')).toBeNull();

    element.querySelector<HTMLButtonElement>('button[aria-label="Nueva pausa"]')?.click();
    await settle();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Nueva pausa');
  });
});
