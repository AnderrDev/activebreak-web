import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { Clock, FixedClock } from '@core/time/clock';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak, ActivityRecord, Goal, Reminder, ReminderDay, User } from '@shared/models';
import { HomeApi } from '../../data-access/home.api';
import { HomeStore } from '../../home.store';
import HomePage from './home-page';

registerLocaleData(localeEsCo);

const ana: User = {
  id: 3,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'medium',
  active: true,
};
const breakOf = (id: number, name: string, intensity: ActiveBreak['intensity']): ActiveBreak => ({
  id,
  name,
  description: 'Descripción',
  durationMinutes: 6,
  intensity,
  categoryId: 1,
  active: true,
  hasVideo: true,
});
const goal: Goal = {
  id: 1,
  userId: 3,
  targetBreaks: 10,
  startDate: '2026-11-30',
  endDate: '2026-12-06',
  status: 'in_progress',
  active: true,
  completedBreaks: 7,
  progressPercentage: 70,
};
const reminder: Reminder = {
  id: 5,
  userId: 3,
  frequencyMinutes: 60,
  startTime: '08:00',
  endTime: '18:00',
  active: true,
};
const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
const reminderDays: ReminderDay[] = weekdays.map((weekday, i) => ({
  id: i + 1,
  reminderId: 5,
  weekday,
}));
const record = (id: number, performedAt: string, completed = true): ActivityRecord => ({
  id,
  userId: 3,
  breakId: 1,
  performedAt,
  completed,
  actualDurationMinutes: completed ? 4 : 0,
});

interface Data {
  goals?: Goal[];
  reminders?: Reminder[];
  history?: ActivityRecord[];
  catalog?: ActiveBreak[];
}

async function setup(data: Data = {}) {
  const catalogBreaks = data.catalog ?? [
    breakOf(1, 'Muñecas', 'low'),
    breakOf(2, 'Hombros', 'medium'),
  ];
  const api = {
    goals: () => of(data.goals ?? [goal]),
    reminders: () => of(data.reminders ?? [reminder]),
    reminderDays: () => of(reminderDays),
    history: () =>
      of(
        data.history ?? [
          record(1, '2026-12-05T14:30:00.000Z'),
          record(2, '2026-12-05T13:30:00.000Z'),
          record(3, '2026-12-04T21:00:00.000Z', false),
          record(4, '2026-12-03T20:30:00.000Z'),
        ],
      ),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      HomeStore,
      { provide: LOCALE_ID, useValue: 'es-CO' },
      { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { timezone: '-0500' } },
      { provide: HomeApi, useValue: api },
      {
        provide: CatalogApi,
        useValue: {
          allBreaks: () => of(catalogBreaks),
          activeBreaks: () => of(catalogBreaks),
          activeCategories: () => of([{ id: 1, name: 'Cuello', active: true }]),
        },
      },
      { provide: SessionStore, useValue: { userId: () => 3, user: signal(ana) } },
      { provide: Clock, useValue: new FixedClock('2026-12-05T15:00:00Z') },
    ],
  });
  const fixture = TestBed.createComponent(HomePage);
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  return { fixture, root, text: (root.textContent ?? '').replace(/\s+/g, ' ') };
}

describe('HomePage', () => {
  it('greets the user and shows the date in Bogotá', async () => {
    const { root, text } = await setup();
    expect(root.querySelector('h1')?.textContent).toContain('Hola, Ana');
    expect(text).toContain('Sábado, 5 de diciembre · hora de Bogotá');
  });

  it('shows the goal of the week from the API fields', async () => {
    const { text } = await setup();
    expect(text).toContain('Meta de la semana');
    expect(text).toContain('7 pausas completadas');
    expect(text).toContain('Meta: 10 pausas');
    expect(text).toContain('30 nov – 6 dic · faltan 3 pausas completadas');
  });

  it('reads «2 pausas completadas · Meta: 1 pausa» when the goal is exceeded (M-09)', async () => {
    const { text } = await setup({
      goals: [
        {
          ...goal,
          targetBreaks: 1,
          completedBreaks: 2,
          progressPercentage: 100,
          status: 'completed',
        },
      ],
    });
    expect(text).toContain('2 pausas completadas');
    expect(text).toContain('Meta: 1 pausa');
    expect(text).toContain('Cumplida');
    expect(text).not.toContain('2 de 1');
  });

  it('has a full-width call to action on phones and uses overline section labels', async () => {
    const { root } = await setup();
    const cta = root.querySelector<HTMLAnchorElement>('a.btn.w-100.d-sm-none');
    expect(cta?.textContent).toContain('Hacer una pausa');
    expect(cta?.getAttribute('href')).toBe('/pausas');
    const labels = Array.from(root.querySelectorAll('h2.ab-overline')).map((h) =>
      h.textContent?.trim(),
    );
    expect(labels).toEqual(['Meta de la semana', 'Próximo aviso', 'Hoy']);
  });

  it('shows the next reminder with its day and schedule', async () => {
    const { text } = await setup();
    expect(text).toContain('Próximo aviso');
    expect(text).toContain('11:00');
    expect(text).toContain('Hoy');
    expect(text).toContain('Cada 60 min · 08:00 – 18:00 · L a S');
  });

  it("shows today's pauses, minutes and the activity level", async () => {
    const { text } = await setup();
    expect(text).toContain('2 pausas');
    expect(text).toContain('8 min en total');
    expect(text).toContain('Tu nivel de actividad:');
    expect(text).toContain('Con video');
    expect(text).toContain('Empezar pausa');
    expect(text).toContain('Medio');
  });

  it('suggests a break of the user level and opens its detail', async () => {
    const { fixture, root, text } = await setup();
    expect(text).toContain('Sugerida para ti');
    expect(
      root.querySelector('section[aria-labelledby="home-suggestion-title"] article h3')
        ?.textContent,
    ).toContain('Hombros');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    root
      .querySelector<HTMLButtonElement>(
        'section[aria-labelledby="home-suggestion-title"] article button',
      )!
      .click();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/pausas', 2]);
  });

  it('lists the three latest records with names and links to the history', async () => {
    const { root } = await setup({
      catalog: [breakOf(1, 'Muñecas', 'low'), breakOf(2, 'Hombros', 'medium')],
    });
    const items = Array.from(root.querySelectorAll('ul.list-group li'));
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain('Muñecas');
    expect(items[0]?.textContent?.replace(/\s+/g, ' ')).toContain('Hoy 09:30 · 4 min');
    expect(items[2]?.textContent?.replace(/\s+/g, ' ')).toContain('Ayer 16:00 · no completada');
    expect(items[2]?.textContent).toContain('No completada');
    expect(root.querySelector('a[href="/historial"]')?.textContent).toContain('Ver historial');
  });

  it('shows an empty state with a link on every card when there is no data', async () => {
    const { root, text } = await setup({ goals: [], reminders: [], history: [], catalog: [] });
    expect(text).toContain('Aún no tienes una meta para esta semana.');
    expect(text).toContain('No tienes recordatorios activos con días asignados.');
    expect(text).toContain('Aún no registras pausas hoy.');
    expect(text).toContain('Aún no hay pausas disponibles en el catálogo.');
    expect(text).toContain('Todavía no tienes actividad registrada.');
    for (const href of ['/metas', '/recordatorios', '/pausas', '/historial']) {
      expect(root.querySelector(`a[href="${href}"]`)).not.toBeNull();
    }
  });
});
