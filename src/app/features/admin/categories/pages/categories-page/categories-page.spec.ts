import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { CategoriesApi } from '../../data-access/categories.api';
import { CategoriesStore } from '../../data-access/categories.store';
import { restoreViewport, stubViewport } from '../../../shared-admin/testing/phone';
import CategoriesPage from './categories-page';

function setup(confirmAnswer = true) {
  const saved = of({ success: true as const, message: 'Categoría guardada', data: {} });
  const api = {
    create: vi.fn(() => saved),
    update: vi.fn(() => saved),
    deactivate: vi.fn(() => of({ success: true as const, message: 'Hecho', data: null })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      CategoriesStore,
      { provide: CategoriesApi, useValue: api },
      {
        provide: CatalogApi,
        useValue: {
          categories: () =>
            of([
              { id: 1, name: 'Cuello', description: 'Zona cervical', active: true },
              { id: 2, name: 'Espalda', active: false },
            ]),
          allBreaks: () =>
            of([
              {
                id: 1,
                name: 'A',
                durationMinutes: 5,
                intensity: 'low',
                categoryId: 1,
                active: true,
                hasVideo: false,
              },
            ]),
        },
      },
      {
        provide: ConfirmDialog,
        useValue: { confirm: vi.fn(() => Promise.resolve(confirmAnswer)) },
      },
    ],
  });
  const fixture = TestBed.createComponent(CategoriesPage);
  fixture.detectChanges();
  const settle = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const confirm = TestBed.inject(ConfirmDialog).confirm as ReturnType<typeof vi.fn>;
  const dialog = () => (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]');
  const click = async (label: string): Promise<void> => {
    const element = fixture.nativeElement as HTMLElement;
    const button = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
      (item) => item.textContent?.trim() === label || item.getAttribute('aria-label') === label,
    );
    button?.click();
    await settle();
  };
  const type = async (selector: string, value: string): Promise<void> => {
    const input = dialog()?.querySelector<HTMLInputElement>(selector);
    if (!input) throw new Error(`No field ${selector}`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  return {
    fixture,
    api,
    confirm,
    dialog,
    click,
    type,
    settle,
    element: fixture.nativeElement as HTMLElement,
  };
}

describe('CategoriesPage', () => {
  it('shows the table with the active-break count and the status', async () => {
    const { settle, element } = setup();
    await settle();
    const rows = Array.from(element.querySelectorAll('table tbody tr')).map((row) =>
      row.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows[0]).toContain('Cuello');
    expect(rows[0]).toContain('1');
    expect(rows[0]).toContain('Activo');
    expect(rows[1]).toContain('Inactivo');
    expect(element.textContent).toContain('Nueva categoría');
  });

  it('asks for confirmation before deactivating', async () => {
    const { settle, api, element } = setup(false);
    await settle();
    const button = element.querySelector<HTMLButtonElement>(
      'button[aria-label="Desactivar Cuello"]',
    );
    button?.click();
    await settle();
    expect(api.deactivate).not.toHaveBeenCalled();
  });

  it('deactivates once confirmed', async () => {
    const { settle, api, element } = setup(true);
    await settle();
    element.querySelector<HTMLButtonElement>('button[aria-label="Desactivar Cuello"]')?.click();
    await settle();
    expect(api.deactivate).toHaveBeenCalledWith(1);
  });

  it('does not submit an invalid form', async () => {
    const { settle, click, api, element } = setup();
    await settle();
    await click('Nueva categoría');
    await click('Guardar categoría');
    expect(api.create).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Este campo es obligatorio.');
  });
});

describe('CategoriesPage form modal (desktop)', () => {
  it('gives the table the full width and keeps the form out of the page until it is opened', async () => {
    const { settle, element, dialog } = setup();
    await settle();
    expect(element.querySelector('.col-lg-8, .col-lg-4')).toBeNull();
    expect(element.querySelector('ab-category-form')).toBeNull();
    expect(dialog()).toBeNull();
  });

  it('«Nueva categoría» opens an empty modal with a subtitle and the actions in its footer', async () => {
    const { settle, click, dialog } = setup();
    await settle();
    await click('Nueva categoría');
    expect(dialog()?.getAttribute('aria-modal')).toBe('true');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Nueva categoría');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toContain(
      'Agrupa las pausas',
    );
    expect(dialog()?.querySelector<HTMLInputElement>('input[formControlName="name"]')?.value).toBe(
      '',
    );
    const footer = Array.from(dialog()?.querySelectorAll('.ab-sheet-footer button') ?? []).map(
      (button) => button.textContent?.trim(),
    );
    expect(footer).toEqual(['Guardar categoría', 'Cancelar']);
  });

  it('«Editar» opens the modal with the category and the catalog subtitle', async () => {
    const { settle, click, dialog } = setup();
    await settle();
    await click('Editar Cuello');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Editar categoría');
    expect(dialog()?.querySelector('.ab-sheet-subtitle')?.textContent).toBe(
      'Los cambios se ven en el catálogo al guardar.',
    );
    expect(dialog()?.querySelector<HTMLInputElement>('input[formControlName="name"]')?.value).toBe(
      'Cuello',
    );
  });

  it('closes the modal and refreshes the list when the save succeeds', async () => {
    const { settle, click, type, dialog, api } = setup();
    await settle();
    await click('Editar Cuello');
    await type('input[formControlName="name"]', 'Cuello alto');
    await click('Guardar categoría');
    await settle();
    expect(api.update).toHaveBeenCalledWith(1, { name: 'Cuello alto' });
    expect(dialog()).toBeNull();
  });

  it('keeps the modal open and shows the error when the save fails', async () => {
    const { settle, click, type, dialog, api, element } = setup();
    api.update.mockReturnValue(
      throwError(() => ({
        status: 409,
        message: 'Ya existe una categoría con ese nombre',
        errors: [],
      })),
    );
    await settle();
    await click('Editar Cuello');
    await type('input[formControlName="name"]', 'Espalda');
    await click('Guardar categoría');
    await settle();
    expect(dialog()).not.toBeNull();
    expect(dialog()?.textContent).toContain('Ya existe una categoría con ese nombre');
    expect(element.querySelector('table')).not.toBeNull();
  });

  it('closes a pristine form without asking', async () => {
    const { settle, click, dialog, confirm } = setup();
    await settle();
    await click('Nueva categoría');
    await click('Cancelar');
    expect(confirm).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('asks «¿Descartar los cambios?» before closing a dirty form, and keeps it open on «no»', async () => {
    const { settle, click, type, dialog, confirm } = setup(false);
    await settle();
    await click('Nueva categoría');
    await type('input[formControlName="name"]', 'Cadera');
    await click('Cancelar');
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: '¿Descartar los cambios?', confirmLabel: 'Descartar' }),
    );
    expect(dialog()).not.toBeNull();
    await click('Cerrar');
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(dialog()).not.toBeNull();
  });

  it('discards the changes when confirmed and reopens empty', async () => {
    const { settle, click, type, dialog, confirm } = setup(true);
    await settle();
    await click('Nueva categoría');
    await type('input[formControlName="name"]', 'Cadera');
    await click('Cancelar');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
    await click('Nueva categoría');
    expect(dialog()?.querySelector<HTMLInputElement>('input[formControlName="name"]')?.value).toBe(
      '',
    );
  });

  it('does not close when the backdrop is clicked', async () => {
    const { settle, click, dialog, element } = setup();
    await settle();
    await click('Nueva categoría');
    element.querySelector<HTMLElement>('.ab-sheet-backdrop')?.click();
    await settle();
    expect(dialog()).not.toBeNull();
  });
});

describe('CategoriesPage on a phone', () => {
  beforeEach(() => stubViewport(true));
  afterEach(() => {
    restoreViewport();
    document.querySelectorAll('.dropdown-menu').forEach((menu) => menu.remove());
  });

  it('lists cards and keeps the form out of the page until it is opened', async () => {
    const { settle, element } = setup();
    await settle();
    const cards = element.querySelectorAll('ab-admin-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Pausas activas: 1');
    expect(element.querySelector('ab-category-form')).toBeNull();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });

  it('«Editar» in the row menu opens the sheet with the category, and Cancelar closes it', async () => {
    const { settle, element } = setup();
    await settle();
    element
      .querySelector<HTMLButtonElement>('button[aria-label="Más acciones de Cuello"]')
      ?.click();
    await settle();
    document.querySelector<HTMLElement>('.dropdown-menu.show .dropdown-item')?.click();
    await settle();
    const dialog = element.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Editar categoría');
    expect(dialog?.querySelector<HTMLInputElement>('input[formControlName="name"]')?.value).toBe(
      'Cuello',
    );
    // Embedded: the sheet already has a title, so the form draws no card or heading of its own.
    expect(dialog?.querySelector('.card')).toBeNull();
    Array.from(dialog?.querySelectorAll('button') ?? [])
      .find((button) => button.textContent?.trim() === 'Cancelar')
      ?.click();
    await settle();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });
});
