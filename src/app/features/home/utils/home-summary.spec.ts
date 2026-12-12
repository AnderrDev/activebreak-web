import { ActiveBreak, ActivityRecord, Goal, Reminder, ReminderDay, Weekday } from '@shared/models';
import {
  dayLabel,
  firstName,
  formatLongDate,
  formatShortRange,
  formatWeekdays,
  pickCurrentGoal,
  pickNextReminder,
  pickSuggestion,
  recentActivity,
  remainingText,
  suggestionCandidates,
  todayTotals,
} from './home-summary';

// Saturday 2026-12-05, 10:00 in Bogotá.
const NOW = new Date('2026-12-05T15:00:00Z');

const goal = (id: number, overrides: Partial<Goal> = {}): Goal => ({
  id,
  userId: 3,
  targetBreaks: 10,
  startDate: '2026-11-30',
  endDate: '2026-12-06',
  status: 'in_progress',
  active: true,
  completedBreaks: 7,
  progressPercentage: 70,
  ...overrides,
});
const reminder = (id: number, overrides: Partial<Reminder> = {}): Reminder => ({
  id,
  userId: 3,
  frequencyMinutes: 60,
  startTime: '08:00',
  endTime: '18:00',
  active: true,
  ...overrides,
});
const days = (reminderId: number, weekdays: Weekday[]): ReminderDay[] =>
  weekdays.map((weekday, index) => ({ id: reminderId * 10 + index, reminderId, weekday }));
const record = (
  id: number,
  performedAt: string,
  overrides: Partial<ActivityRecord> = {},
): ActivityRecord => ({
  id,
  userId: 3,
  breakId: 1,
  performedAt,
  completed: true,
  actualDurationMinutes: 4,
  ...overrides,
});
const item = (id: number, intensity: ActiveBreak['intensity'], active = true): ActiveBreak => ({
  id,
  name: `Pausa ${id}`,
  durationMinutes: 5,
  intensity,
  categoryId: 1,
  active,
  hasVideo: false,
});

describe('home-summary', () => {
  describe('dates', () => {
    it('formats the long date in Bogotá', () => {
      expect(formatLongDate(NOW)).toBe('Sábado, 5 de diciembre');
      // 03:00Z of the 6th is still the evening of Saturday the 5th in Bogotá.
      expect(formatLongDate(new Date('2026-12-06T03:00:00Z'))).toBe('Sábado, 5 de diciembre');
    });

    it('formats short ranges', () => {
      expect(formatShortRange('2026-12-01', '2026-12-07')).toBe('1 – 7 dic');
      expect(formatShortRange('2026-11-24', '2026-12-02')).toBe('24 nov – 2 dic');
    });

    it('takes the first name', () => {
      expect(firstName('Ana Torres')).toBe('Ana');
      expect(firstName('  Ana  ')).toBe('Ana');
      expect(firstName(undefined)).toBe('');
    });
  });

  describe('goal of the week', () => {
    it('ignores deleted and expired goals, and completed goals outside today', () => {
      const goals = [
        goal(1, { status: 'completed', startDate: '2026-11-23', endDate: '2026-11-29' }),
        goal(2, { active: false }),
        goal(3, { status: 'expired' }),
      ];
      expect(pickCurrentGoal(goals, '2026-12-05')).toBeNull();
    });

    it("shows this week's goal when it is already completed", () => {
      const goals = [goal(1, { status: 'completed' })];
      expect(pickCurrentGoal(goals, '2026-12-05')?.id).toBe(1);
    });

    it('prefers the goal that contains today', () => {
      const goals = [goal(1, { startDate: '2026-12-07', endDate: '2026-12-13' }), goal(2)];
      expect(pickCurrentGoal(goals, '2026-12-05')?.id).toBe(2);
      expect(pickCurrentGoal([goals[0]!], '2026-12-05')?.id).toBe(1);
    });

    it('describes what is left', () => {
      expect(remainingText({ targetBreaks: 10, completedBreaks: 7 })).toBe(
        'faltan 3 pausas completadas',
      );
      expect(remainingText({ targetBreaks: 10, completedBreaks: 9 })).toBe(
        'falta 1 pausa completada',
      );
      expect(remainingText({ targetBreaks: 10, completedBreaks: 10 })).toBe('meta alcanzada');
    });
  });

  describe('next reminder', () => {
    it('picks the earliest one among the reminders', () => {
      const reminders = [
        reminder(1, { startTime: '14:00', endTime: '18:00' }),
        reminder(2, { startTime: '10:30', endTime: '12:00', frequencyMinutes: 30 }),
      ];
      const allDays = { 1: days(1, ['saturday']), 2: days(2, ['saturday']) };
      const next = pickNextReminder(reminders, allDays, NOW);
      expect(next?.reminder.id).toBe(2);
      expect(next?.at.toISOString()).toBe('2026-12-05T15:30:00.000Z');
    });

    it('skips inactive reminders and reminders without days', () => {
      const reminders = [reminder(1, { active: false }), reminder(2)];
      expect(pickNextReminder(reminders, { 1: days(1, ['saturday']), 2: [] }, NOW)).toBeNull();
      expect(pickNextReminder([], {}, NOW)).toBeNull();
    });

    it('moves to the next matching weekday when today is over', () => {
      const late = new Date('2026-12-05T23:30:00Z'); // 18:30, after the end
      const next = pickNextReminder([reminder(1)], { 1: days(1, ['saturday', 'monday']) }, late);
      expect(next?.at.toISOString()).toBe('2026-12-07T13:00:00.000Z'); // Monday 08:00
    });

    it('labels the day relative to now', () => {
      expect(dayLabel(new Date('2026-12-05T20:00:00Z'), NOW)).toBe('Hoy');
      expect(dayLabel(new Date('2026-12-06T14:00:00Z'), NOW)).toBe('Mañana');
      expect(dayLabel(new Date('2026-12-07T13:00:00Z'), NOW)).toBe('Lunes');
    });

    it('formats the weekdays', () => {
      const of = (list: Weekday[]) => days(1, list);
      expect(formatWeekdays(of(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']))).toBe(
        'L a V',
      );
      expect(formatWeekdays(of(['saturday', 'monday', 'wednesday']))).toBe('L, X, S');
      expect(formatWeekdays(of(['monday', 'tuesday']))).toBe('L, M');
      expect(formatWeekdays(of(['monday', 'tuesday', 'wednesday', 'friday', 'saturday']))).toBe(
        'L a X, V, S',
      );
      expect(
        formatWeekdays(
          of(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']),
        ),
      ).toBe('Todos los días');
      expect(formatWeekdays([])).toBe('Sin días');
    });
  });

  describe('today and recent activity', () => {
    const records = [
      record(1, '2026-12-05T14:30:00.000Z'), // today 09:30
      record(2, '2026-12-05T13:30:00.000Z', { actualDurationMinutes: 3 }), // today 08:30
      record(3, '2026-12-05T13:00:00.000Z', { completed: false, actualDurationMinutes: 0 }),
      record(4, '2026-12-04T21:00:00.000Z'), // yesterday 16:00
      // 2026-12-05T02:00Z is 21:00 of the 4th in Bogotá: not today.
      record(5, '2026-12-05T02:00:00.000Z'),
    ];

    it('totals only today in Bogotá time', () => {
      expect(todayTotals(records, '2026-12-05')).toEqual({ records: 3, completed: 2, minutes: 7 });
      expect(todayTotals([], '2026-12-05')).toEqual({ records: 0, completed: 0, minutes: 0 });
    });

    it('returns the three latest with names and friendly dates', () => {
      const names = new Map([[1, 'Movilidad de muñecas']]);
      const recent = recentActivity(records, names, NOW);
      expect(recent.map((r) => r.id)).toEqual([1, 2, 3]);
      expect(recent[0]).toEqual({
        id: 1,
        name: 'Movilidad de muñecas',
        completed: true,
        when: 'Hoy 09:30',
        minutes: 4,
      });
      const more = recentActivity(records, names, NOW, 5);
      expect(more[3]?.when).toBe('Ayer 21:00');
      expect(more[4]?.when).toBe('Ayer 16:00');
    });

    it('falls back to a neutral name and a dd/MM date', () => {
      const old = [record(9, '2026-12-01T20:30:00.000Z', { breakId: 99 })];
      expect(recentActivity(old, new Map(), NOW)[0]).toMatchObject({
        name: 'Pausa',
        when: '01/12 15:30',
      });
    });
  });

  describe('suggestion', () => {
    const catalog = [item(1, 'low'), item(2, 'medium'), item(3, 'medium'), item(4, 'high', false)];

    it('matches the intensity to the level', () => {
      expect(suggestionCandidates(catalog, 'low').map((b) => b.id)).toEqual([1]);
      expect(suggestionCandidates(catalog, 'medium').map((b) => b.id)).toEqual([2, 3]);
    });

    it('falls back to any active break when none matches', () => {
      expect(suggestionCandidates(catalog, 'high').map((b) => b.id)).toEqual([1, 2, 3]);
      expect(suggestionCandidates(catalog, undefined).map((b) => b.id)).toEqual([1, 2, 3]);
    });

    it('cycles through the candidates and handles an empty catalog', () => {
      expect(pickSuggestion(catalog, 'medium', 0)?.id).toBe(2);
      expect(pickSuggestion(catalog, 'medium', 1)?.id).toBe(3);
      expect(pickSuggestion(catalog, 'medium', 2)?.id).toBe(2);
      expect(pickSuggestion([], 'medium')).toBeNull();
    });
  });
});
