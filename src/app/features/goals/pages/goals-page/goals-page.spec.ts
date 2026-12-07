import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { Clock, FixedClock } from '@core/time/clock';
import { ApiError, ApiSuccess, Goal } from '@shared/models';
import { GoalsApi } from '../../data-access/goals.api';
import { GoalsStore } from '../../goals.store';
import GoalsPage from './goals-page';

const goal = (id: number, overrides: Partial<Goal> = {}): Goal => ({
  id,
  userId: 3,
  targetBreaks: 10,
  startDate: '2026-12-01',
  endDate: '2026-12-07',
  status: 'in_progress',
  active: true,
  completedBreaks: 7,
  progressPercentage: 70,
  ...overrides,
});
const ok = <T>(data: T): ApiSuccess<T> => ({ success: true, message: 'Hecho', data });

async function setup(goals: Goal[], compact = false) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: compact,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
  const api = {
    listByUser: vi.fn(() => of(goals)),
    create: vi.fn(() => of(ok(goal(9)))),
    update: vi.fn(() => of(ok(goal(1)))),
    remove: vi.fn(() => of(ok(null))),
  };
  const confirm = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      GoalsStore,
      { provide: GoalsApi, useValue: api },
      { provide: SessionStore, useValue: { userId: () => 3 } },
      { provide: Clock, useValue: new FixedClock('2026-12-05T15:00:00Z') },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
  const fixture = TestBed.createComponent(GoalsPage);
  await fixture.whenStable();
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const buttons = (text: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button:not(.dropdown-item)')).filter(
      (b) => b.textContent?.trim() === text,
    );
  const newGoal = () =>
    root.querySelector<HTMLButtonElement>('header button[aria-label="Nueva meta"]')!;
  return { api, confirm, fixture, root, settle, buttons, newGoal };
}

afterEach(() => vi.unstubAllGlobals());

describe('GoalsPage', () => {
  it('shows the heading, the tabs and one card per goal with its status', async () => {
    const { root } = await setup([
      goal(1),
      goal(2, { status: 'completed', progressPercentage: 100, completedBreaks: 10 }),
      goal(3, { status: 'expired' }),
    ]);
    expect(root.querySelector('h1')?.textContent).toContain('Metas semanales');
    const tabs = Array.from(root.querySelectorAll('ab-segmented button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual(['Todas', 'En curso', 'Cumplidas', 'Vencidas']);
    expect(root.querySelectorAll('ab-goal-card')).toHaveLength(3);
    expect(root.textContent).toContain('En curso');
    expect(root.textContent).toContain('Cumplida');
    expect(root.textContent).toContain('Vencida');
    expect(root.textContent).toContain('1 – 7 dic 2026');
    expect(root.textContent).toContain('7 completadas · 70 %');
    expect(root.querySelector('ab-goal-card h3')?.textContent).toBe('Meta: 10 pausas');
  });

  it('only offers «Editar» on goals in progress', async () => {
    const { buttons } = await setup([goal(1), goal(2, { status: 'completed' })]);
    expect(buttons('Editar')).toHaveLength(1);
    expect(buttons('Eliminar')).toHaveLength(2);
  });

  it('filters by tab on the client', async () => {
    const { root, settle } = await setup([goal(1), goal(2, { status: 'completed' })]);
    const tab = (label: string) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('ab-segmented button')).find(
        (b) => b.textContent?.trim() === label,
      )!;
    tab('Cumplidas').click();
    await settle();
    expect(root.querySelectorAll('ab-goal-card')).toHaveLength(1);
    tab('Vencidas').click();
    await settle();
    expect(root.querySelectorAll('ab-goal-card')).toHaveLength(0);
    expect(root.textContent).toContain('No hay metas en este estado');
  });

  it('shows an empty state with a call to create the first goal', async () => {
    const { root } = await setup([]);
    expect(root.textContent).toContain('Aún no tienes metas');
    expect(root.textContent).toContain('Crear mi primera meta');
  });

  it('opens the form with the current week and validates the range', async () => {
    const { root, newGoal, settle } = await setup([]);
    newGoal().click();
    await settle();
    const dates = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="date"]'));
    expect(dates.map((d) => d.value)).toEqual(['2026-11-30', '2026-12-06']);

    dates[1]!.value = '2026-12-20';
    dates[1]!.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(root.querySelector('.invalid-feedback')?.textContent).toContain('máximo 7 días');
  });

  it('creates a goal and closes the form', async () => {
    const { api, root, newGoal, settle } = await setup([]);
    newGoal().click();
    await settle();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(api.create).toHaveBeenCalledWith({
      userId: 3,
      targetBreaks: 10,
      startDate: '2026-11-30',
      endDate: '2026-12-06',
    });
    expect(root.querySelector('ab-goal-form')).toBeNull();
  });

  it('shows the 409 for an overlapping goal inside the form and keeps it open', async () => {
    const { api, root, newGoal, settle } = await setup([]);
    const conflict: ApiError = {
      status: 409,
      message: 'Ya tienes una meta activa entre 2026-12-01 y 2026-12-07',
      errors: [],
    };
    api.create.mockReturnValue(throwError(() => conflict));
    newGoal().click();
    await settle();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    const alert = root.querySelector('ab-goal-form .alert-warning');
    expect(alert?.textContent).toContain('Ya tienes una meta activa entre 2026-12-01');
  });

  it('sends only the changed fields when editing', async () => {
    const { api, root, buttons, settle } = await setup([goal(1)]);
    buttons('Editar')[0]!.click();
    await settle();
    expect(root.querySelector('h2')?.textContent).toContain('Editar meta');
    const target = root.querySelector<HTMLInputElement>('input[type="number"]')!;
    target.value = '12';
    target.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(api.update).toHaveBeenCalledWith(1, { targetBreaks: 12 });
  });

  it('asks for confirmation before deleting and reloads the list', async () => {
    const { api, confirm, buttons, settle } = await setup([goal(1)]);
    buttons('Eliminar')[0]!.click();
    await settle();
    expect(confirm).toHaveBeenCalled();
    expect(api.remove).toHaveBeenCalledWith(1);
    expect(api.listByUser).toHaveBeenCalledTimes(2);
  });

  it('does not delete when the confirmation is cancelled', async () => {
    const { api, confirm, buttons, settle } = await setup([goal(1)]);
    confirm.mockResolvedValue(false);
    buttons('Eliminar')[0]!.click();
    await settle();
    expect(api.remove).not.toHaveBeenCalled();
  });
});

describe('GoalsPage on a phone', () => {
  const open = (root: HTMLElement) =>
    root.querySelector<HTMLButtonElement>('header button[aria-label="Nueva meta"]')!.click();

  it('shows the filters as one-line chips', async () => {
    const { root } = await setup([goal(1)], true);
    expect(root.querySelector('ab-segmented')).toBeNull();
    const chips = Array.from(root.querySelectorAll('ab-filter-chips .ab-chip')).map((b) =>
      b.textContent?.trim(),
    );
    expect(chips).toEqual(['Todas', 'En curso', 'Cumplidas', 'Vencidas']);
  });

  it('filters with the chips', async () => {
    const { root, settle } = await setup([goal(1), goal(2, { status: 'completed' })], true);
    Array.from(root.querySelectorAll<HTMLButtonElement>('.ab-chip'))
      .find((b) => b.textContent?.trim() === 'Cumplidas')!
      .click();
    await settle();
    expect(root.querySelectorAll('ab-goal-card')).toHaveLength(1);
  });

  it('opens «+ Nueva» in a bottom sheet, not as an inline card (M-03)', async () => {
    const { root, settle } = await setup([goal(1)], true);
    open(root);
    await settle();
    expect(root.querySelector('.ab-sheet .ab-sheet-title')?.textContent).toContain('Nueva meta');
    expect(root.querySelector('.card ab-goal-form, ab-goal-form .card')).toBeNull();
    expect(root.querySelectorAll('ab-goal-card')).toHaveLength(1);
    expect(root.querySelector('.ab-sheet-footer')?.textContent).toContain('Crear meta');
  });

  it('creates the goal from the sheet footer and closes the sheet', async () => {
    const { api, root, settle } = await setup([], true);
    open(root);
    await settle();
    root.querySelector<HTMLButtonElement>('.ab-sheet-footer button[type="submit"]')!.click();
    await settle();
    expect(api.create).toHaveBeenCalledWith({
      userId: 3,
      targetBreaks: 10,
      startDate: '2026-11-30',
      endDate: '2026-12-06',
    });
    expect(root.querySelector('.ab-sheet')).toBeNull();
  });

  it('closes the sheet with «Cancelar» without saving', async () => {
    const { api, root, settle } = await setup([], true);
    open(root);
    await settle();
    root.querySelector<HTMLButtonElement>('.ab-sheet-footer .btn-link')!.click();
    await settle();
    expect(root.querySelector('.ab-sheet')).toBeNull();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('deletes through the row menu keeping the confirmation', async () => {
    const { api, confirm, root, settle } = await setup([goal(1)], true);
    root.querySelector<HTMLButtonElement>('ab-goal-card ab-row-menu button')!.click();
    await settle();
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.dropdown-item'))
      .find((b) => b.textContent?.trim() === 'Eliminar')!
      .click();
    await settle();
    expect(confirm).toHaveBeenCalled();
    expect(api.remove).toHaveBeenCalledWith(1);
  });

  it('edits through the row menu in the sheet', async () => {
    const { root, settle } = await setup([goal(1)], true);
    root.querySelector<HTMLButtonElement>('ab-goal-card ab-row-menu button')!.click();
    await settle();
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.dropdown-item'))
      .find((b) => b.textContent?.trim() === 'Editar')!
      .click();
    await settle();
    expect(root.querySelector('.ab-sheet-title')?.textContent).toContain('Editar meta');
  });
});
