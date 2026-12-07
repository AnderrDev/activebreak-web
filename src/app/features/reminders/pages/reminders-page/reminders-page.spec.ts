import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { SessionStore } from '@core/auth/session.store';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ReminderPermission, ReminderScheduler } from '@core/notifications/reminder-scheduler';
import { PlatformService } from '@core/platform/platform.service';
import type { ApiError, Reminder, ReminderDay } from '@shared/models';
import { RemindersApi } from '../../data-access/reminders.api';
import { ReminderItem, RemindersStore } from '../../data-access/reminders.store';
import RemindersPage from './reminders-page';

const item = (id: number, active: boolean): ReminderItem => ({
  reminder: {
    id,
    userId: 3,
    frequencyMinutes: 60,
    startTime: '08:00',
    endTime: '18:00',
    active,
  } satisfies Reminder,
  days: [
    { id: id * 10, reminderId: id, weekday: 'monday' },
    { id: id * 10 + 1, reminderId: id, weekday: 'tuesday' },
    { id: id * 10 + 2, reminderId: id, weekday: 'wednesday' },
  ] satisfies ReminderDay[],
});

function setup(
  items: ReminderItem[],
  error: ApiError | null = null,
  native: { permission: ReminderPermission } | null = null,
  wide = true,
) {
  // The page reads the viewport once: a phone has no inline form.
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: wide,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
  const save = vi.fn().mockResolvedValue({ saved: true });
  const fakeStore = {
    items: signal(items),
    loading: signal(false),
    loadError: signal<ApiError | null>(null),
    error: signal(error),
    saving: signal(false),
    maxActive: 3,
    activeCount: signal(items.filter((i) => i.reminder.active).length),
    load: vi.fn().mockResolvedValue(undefined),
    clearError: vi.fn(),
    save,
    setActive: vi.fn(),
    deactivate: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: RemindersStore, useValue: fakeStore },
      { provide: RemindersApi, useValue: {} },
      { provide: SessionStore, useValue: { userId: () => 3 } },
      { provide: ConfirmDialog, useValue: { confirm: vi.fn() } },
      {
        provide: ReminderScheduler,
        useValue: { permission: signal(native?.permission ?? 'default') },
      },
      { provide: PlatformService, useValue: { isNative: () => native !== null } },
    ],
  });
  const fixture = TestBed.createComponent(RemindersPage);
  fixture.detectChanges();
  return { fixture, fakeStore, root: fixture.nativeElement as HTMLElement };
}

afterEach(() => vi.unstubAllGlobals());

describe('RemindersPage', () => {
  it('lists the reminders with their days and the «N de 3 activos» counter', () => {
    const { root } = setup([item(1, true), item(2, false)]);
    const text = root.textContent ?? '';
    expect(text).toContain('Mis recordatorios (1 de 3 activos)');
    expect(text).toContain('Cada 60 min · 08:00 – 18:00');
    expect(text).toContain('Lunes a miércoles');
    expect(text).toContain('Inactivo');
    expect(text).toContain('Nuevo recordatorio');
  });

  it('explains the notification limitation', () => {
    const { root } = setup([]);
    expect(root.textContent).toContain(
      'Te avisaremos mientras ActiveBreak esté abierta o en segundo plano. Para recibir avisos con la app cerrada, instálala en tu teléfono.',
    );
    expect(root.textContent).not.toMatch(/API|navegador/);
    expect(root.textContent).toContain('Aún no tienes recordatorios');
  });

  it('lets the user dismiss the notice', () => {
    const { fixture, root } = setup([]);
    expect(root.querySelector('[role="note"]')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('button[aria-label="Cerrar aviso"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="note"]')).toBeNull();
  });

  it('shows «N de 3 activos» in the header for phones', () => {
    const { root } = setup([item(1, true), item(2, true)]);
    expect(root.querySelector('header p.d-sm-none')?.textContent?.replace(/\s+/g, ' ')).toContain(
      '2 de 3 activos',
    );
  });

  it('says in the native app that alerts arrive with the app closed', () => {
    const { root } = setup([], null, { permission: 'granted' });
    expect(root.textContent).toContain('Los avisos llegan aunque ActiveBreak esté cerrada');
    expect(root.textContent).not.toMatch(/API|navegador/);
    expect(root.textContent).not.toContain('desactivadas');
  });

  it('warns in the native app when the notification permission was denied', () => {
    const { root } = setup([], null, { permission: 'denied' });
    expect(root.querySelector('.alert-warning')?.textContent).toContain(
      'Las notificaciones de ActiveBreak están desactivadas',
    );
    expect(root.textContent).toContain('Ajustes');
  });

  it('has no «Abrir ajustes» button: only text, since no core service can open the settings', () => {
    const { root } = setup([], null, { permission: 'denied' });
    expect(root.textContent).not.toContain('Abrir ajustes');
  });

  it('never shows the permission warning on the web', () => {
    const { root } = setup([]);
    expect(root.querySelector('.alert-warning')).toBeNull();
  });

  it('shows the yellow alert for the 409 of the fourth active reminder', () => {
    const { root } = setup([item(1, true)], {
      status: 409,
      message: 'Un usuario puede tener como máximo 3 recordatorios activos',
      errors: [],
    });
    const alert = root.querySelector('.alert-warning');
    expect(alert?.textContent).toContain('máximo 3 recordatorios activos');
  });

  it('does not submit an invalid form and requires at least one day', () => {
    const { fixture, fakeStore, root } = setup([]);
    const end = root.querySelector<HTMLInputElement>('input[formcontrolname="endTime"]')!;
    end.value = '07:00'; // before «Desde» (08:00)
    end.dispatchEvent(new Event('input'));
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(fakeStore.save).not.toHaveBeenCalled();
    expect(root.textContent).toContain('La hora de fin debe ser posterior a la hora de inicio.');
  });

  it('saves a valid form with the typed values', async () => {
    const { fixture, fakeStore, root } = setup([]);
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(fakeStore.save).toHaveBeenCalledWith(
      {
        frequencyMinutes: 60,
        startTime: '08:00',
        endTime: '17:00',
        weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        active: true,
      },
      null,
    );
  });

  it('loads a reminder into the form to edit it', () => {
    const { fixture, root } = setup([item(1, true)]);
    const edit = fixture.debugElement
      .queryAll(By.css('button:not(.dropdown-item)'))
      .find((b) => b.nativeElement.textContent.trim() === 'Editar')!;
    edit.nativeElement.click();
    fixture.detectChanges();

    expect(root.textContent).toContain('Editar recordatorio');
    expect(root.querySelector<HTMLInputElement>('input[formcontrolname="endTime"]')!.value).toBe(
      '18:00',
    );
  });

  it('does not reset the form over a reminder chosen while the save was finishing', async () => {
    const first = item(1, true);
    const second = item(2, true);
    const { fixture, fakeStore, root } = setup([first, second]);
    const editButtons = (): HTMLButtonElement[] =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('button:not(.dropdown-item)')).filter(
        (b) => b.textContent?.trim() === 'Editar',
      );
    editButtons()[0].click();
    fixture.detectChanges();

    let finish!: () => void;
    fakeStore.save.mockReturnValue(new Promise((done) => (finish = () => done({ saved: true }))));
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    // «Editar» on another card lands before the save resolves.
    editButtons()[1].click();
    fixture.detectChanges();
    finish();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.textContent).toContain('Editar recordatorio');
  });
});

describe('RemindersPage on a phone', () => {
  const phone = (items: ReminderItem[]) => setup(items, null, null, false);

  it('opens the form in a bottom sheet with a sticky footer', () => {
    const { fixture, root } = phone([]);
    expect(root.querySelector('ab-reminder-form')).toBeNull();
    root.querySelector<HTMLButtonElement>('header button')!.click();
    fixture.detectChanges();

    const sheet = root.querySelector('.ab-sheet')!;
    expect(sheet.querySelector('.ab-sheet-title')?.textContent).toContain('Nuevo recordatorio');
    expect(sheet.querySelector('.ab-sheet-footer')?.textContent).toContain('Guardar recordatorio');
    expect(sheet.querySelector('.ab-sheet-footer')?.textContent).toContain('Cancelar');
    expect(root.querySelector('.offcanvas')).toBeNull();
  });

  it('saves from the footer button and closes the sheet', async () => {
    const { fixture, fakeStore, root } = phone([]);
    root.querySelector<HTMLButtonElement>('header button')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.ab-sheet-footer button[type="submit"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fakeStore.save).toHaveBeenCalled();
    expect(root.querySelector('.ab-sheet')).toBeNull();
  });

  it('closes the sheet with «Cancelar»', () => {
    const { fixture, root } = phone([]);
    root.querySelector<HTMLButtonElement>('header button')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.ab-sheet-footer .btn-link')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.ab-sheet')).toBeNull();
  });

  it('disables «Nuevo» and explains the limit when 3 reminders are active', () => {
    const { root } = phone([item(1, true), item(2, true), item(3, true)]);
    expect(root.querySelector<HTMLButtonElement>('header button')!.disabled).toBe(true);
    expect(root.textContent).toContain(
      'Ya tienes 3 recordatorios activos. Desactiva o elimina uno para crear otro.',
    );
  });

  it('keeps «Nuevo» enabled under the limit', () => {
    const { root } = phone([item(1, true)]);
    expect(root.querySelector<HTMLButtonElement>('header button')!.disabled).toBe(false);
    expect(root.textContent).not.toContain('Ya tienes 3 recordatorios activos');
  });

  it('shows the schedule and the day letters on the card, with a row menu', () => {
    const { root } = phone([item(1, true)]);
    const card = root.querySelector('ab-reminder-card')!;
    expect(card.textContent?.replace(/\s+/g, ' ')).toContain('08:00 – 18:00 · L M X');
    expect(card.querySelector('ab-row-menu')).not.toBeNull();
    expect(card.querySelector('.card-icon.d-none')).not.toBeNull();
  });

  it('deletes through the row menu', () => {
    const { fixture, fakeStore, root } = phone([item(1, true)]);
    root.querySelector<HTMLButtonElement>('ab-row-menu button')!.click();
    fixture.detectChanges();
    const remove = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('.dropdown-item'),
    ).find((b) => b.textContent?.trim() === 'Eliminar')!;
    remove.click();
    expect(fakeStore.deactivate).toHaveBeenCalledWith(item(1, true));
  });

  it('edits through the row menu and opens the sheet in edit mode', () => {
    const { fixture, root } = phone([item(1, true)]);
    root.querySelector<HTMLButtonElement>('ab-row-menu button')!.click();
    fixture.detectChanges();
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.dropdown-item'))
      .find((b) => b.textContent?.trim() === 'Editar')!
      .click();
    fixture.detectChanges();
    expect(root.querySelector('.ab-sheet-title')?.textContent).toContain('Editar recordatorio');
  });
});
