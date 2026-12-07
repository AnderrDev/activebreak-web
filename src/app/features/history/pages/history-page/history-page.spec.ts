import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { Clock, FixedClock } from '@core/time/clock';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak, ActivityRecord, ApiSuccess } from '@shared/models';
import { HistoryApi } from '../../data-access/history.api';
import { HistoryStore } from '../../history.store';
import HistoryPage from './history-page';

registerLocaleData(localeEsCo);

const record = (id: number, performedAt: string, overrides: Partial<ActivityRecord> = {}) =>
  ({
    id,
    userId: 3,
    breakId: 1,
    performedAt,
    completed: true,
    actualDurationMinutes: 4,
    ...overrides,
  }) satisfies ActivityRecord;
const cuello: ActiveBreak = {
  id: 1,
  name: 'Movilidad de muñecas',
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 1,
  active: false,
  hasVideo: false,
};

async function setup(records: ActivityRecord[], mobile = false) {
  if (mobile) {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }
  const api = {
    listByUser: vi.fn(() => of(records)),
    remove: vi.fn(() =>
      of({ success: true, message: 'Eliminado', data: null } as ApiSuccess<null>),
    ),
  };
  const confirm = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      HistoryStore,
      { provide: LOCALE_ID, useValue: 'es-CO' },
      { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { timezone: '-0500' } },
      { provide: HistoryApi, useValue: api },
      { provide: CatalogApi, useValue: { allBreaks: () => of([cuello]) } },
      { provide: SessionStore, useValue: { userId: () => 3 } },
      { provide: Clock, useValue: new FixedClock('2026-12-05T15:00:00Z') },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
  const fixture = TestBed.createComponent(HistoryPage);
  await fixture.whenStable();
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { api, confirm, root, settle };
}

describe('HistoryPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  const data = [
    record(1, '2026-12-05T14:30:00.000Z'),
    record(2, '2026-12-04T21:00:00.000Z', { completed: false, actualDurationMinutes: 0 }),
    record(3, '2026-11-01T15:00:00.000Z'),
  ];

  it('shows the heading, the ranges, the four statistics and the table in Bogotá time', async () => {
    const { root } = await setup(data);
    expect(root.querySelector('h1')?.textContent).toContain('Historial');
    const ranges = Array.from(root.querySelectorAll('ab-segmented button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(ranges).toEqual(['7 días', '30 días', 'Todo']);
    const text = root.textContent ?? '';
    for (const label of [
      'Pausas registradas',
      'Completadas',
      'Minutos en movimiento',
      'Días activos',
    ]) {
      expect(text).toContain(label);
    }
    expect(text).toContain('2 de 7');
    expect(root.querySelector('table caption')).not.toBeNull();
    const firstRow = root.querySelector('tbody tr')!.textContent ?? '';
    expect(firstRow).toContain('05/12/2026 09:30');
    expect(firstRow).toContain('Movilidad de muñecas');
    expect(firstRow).toContain('4 min');
    expect(firstRow).toContain('Completada');
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(root.querySelector('tbody')!.textContent).toContain('No completada');
  });

  it('widens the range on «Todo»', async () => {
    const { root, settle } = await setup(data);
    Array.from(root.querySelectorAll<HTMLButtonElement>('ab-segmented button'))
      .find((b) => b.textContent?.trim() === 'Todo')!
      .click();
    await settle();
    expect(root.querySelectorAll('tbody tr')).toHaveLength(3);
  });

  it('asks for confirmation and then deletes the record', async () => {
    const { api, confirm, root, settle } = await setup(data);
    root.querySelector<HTMLButtonElement>('tbody button')!.click();
    await settle();
    expect(confirm).toHaveBeenCalled();
    expect(api.remove).toHaveBeenCalledWith(1);
    expect(api.listByUser).toHaveBeenCalledTimes(2);
  });

  it('does not delete when the confirmation is cancelled', async () => {
    const { api, confirm, root, settle } = await setup(data);
    confirm.mockResolvedValue(false);
    root.querySelector<HTMLButtonElement>('tbody button')!.click();
    await settle();
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('shows an empty state without records', async () => {
    const { root } = await setup([]);
    expect(root.textContent).toContain('Aún no hay pausas aquí');
  });

  it('desktop: the header link says «Hacer una pausa» and goes to the catalog', async () => {
    const { root } = await setup(data);
    const link = root.querySelector<HTMLAnchorElement>('ab-page-header a');
    expect(link?.textContent?.trim()).toBe('Hacer una pausa');
    expect(link?.getAttribute('href')).toBe('/pausas');
    expect(root.textContent).not.toContain('Registrar una pausa');
  });

  describe('on a phone', () => {
    it('uses filter chips, groups by day with a row menu and no per-row delete button', async () => {
      const { root, confirm, api, settle } = await setup(data, true);
      expect(root.querySelector('ab-segmented')).toBeNull();
      const chips = Array.from(root.querySelectorAll('ab-filter-chips [role="radio"]')).map((b) =>
        b.textContent?.trim(),
      );
      expect(chips).toEqual(['7 días', '30 días', 'Todo']);
      const titles = Array.from(root.querySelectorAll('h2.ab-overline')).map((h) =>
        h.textContent?.trim(),
      );
      expect(titles).toEqual(['Hoy', 'Ayer']);
      const first = root.querySelector('ul.list-group li')!;
      expect(first.textContent).toContain('09:30 · 4 min');
      expect(first.textContent).toContain('Completada');
      expect(root.querySelector('ul.list-group .btn-outline-danger')).toBeNull();

      first.querySelector<HTMLButtonElement>('ab-row-menu button')!.click();
      await settle();
      const item = Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('.dropdown-menu.show .dropdown-item'),
      ).find((i) => i.textContent?.trim() === 'Eliminar')!;
      item.click();
      await settle();
      expect(confirm).toHaveBeenCalled();
      expect(api.remove).toHaveBeenCalledWith(1);
    });

    it('hides the subtitle and shows a single «Hacer una pausa» in the empty state', async () => {
      const { root } = await setup([], true);
      expect(root.querySelector('ab-page-header p')).toBeNull();
      const links = Array.from(root.querySelectorAll('a')).filter(
        (a) => a.textContent?.trim() === 'Hacer una pausa',
      );
      expect(links).toHaveLength(1);
    });
  });
});
