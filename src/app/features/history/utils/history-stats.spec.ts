import { ActivityRecord } from '@shared/models';
import { computeStats, dayLabel, filterByRange, groupByDay, rangeStart } from './history-stats';

const TODAY = '2026-12-05';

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

// Instants are UTC; Bogotá is UTC-5.
const records: ActivityRecord[] = [
  record(1, '2026-12-05T14:30:00.000Z'), // 05/12 09:30
  record(2, '2026-12-05T13:30:00.000Z', { actualDurationMinutes: 3 }), // 05/12 08:30
  record(3, '2026-12-04T21:00:00.000Z', { completed: false, actualDurationMinutes: 0 }), // 04/12 16:00
  record(4, '2026-11-29T15:00:00.000Z'), // 29/11: 6 days ago, inside 7 días
  record(5, '2026-11-28T15:00:00.000Z'), // 28/11: 7 days ago, outside 7 días
  record(6, '2026-11-06T15:00:00.000Z'), // 06/11: outside 30 días (29 days ago is the edge)
];

describe('history-stats', () => {
  it('starts the range today and N-1 days before', () => {
    expect(rangeStart('7d', TODAY)).toBe('2026-11-29');
    expect(rangeStart('30d', TODAY)).toBe('2026-11-06');
    expect(rangeStart('all', TODAY)).toBeNull();
    expect(rangeStart('7d', '2026-01-03')).toBe('2025-12-28');
  });

  it('filters «7 días» with calendar days in Bogotá', () => {
    expect(filterByRange(records, '7d', TODAY).map((r) => r.id)).toEqual([1, 2, 3, 4]);
  });

  it('filters «30 días» and «Todo»', () => {
    expect(filterByRange(records, '30d', TODAY).map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(filterByRange(records, 'all', TODAY)).toHaveLength(6);
  });

  it('assigns a record near midnight to its Bogotá day, not its UTC day', () => {
    // 2026-12-06T03:00Z is 22:00 of the 5th in Bogotá.
    const late = [record(7, '2026-12-06T03:00:00.000Z')];
    expect(filterByRange(late, '7d', TODAY)).toHaveLength(1);
    // 2026-11-29T03:00Z is 22:00 of the 28th in Bogotá: outside the range.
    const early = [record(8, '2026-11-29T03:00:00.000Z')];
    expect(filterByRange(early, '7d', TODAY)).toHaveLength(0);
  });

  it('computes the four statistics', () => {
    const stats = computeStats(filterByRange(records, '7d', TODAY), '7d', TODAY);
    expect(stats).toEqual({
      total: 4,
      completed: 3,
      completedPercentage: 75,
      minutes: 11,
      activeDays: 3,
      rangeDays: 7,
    });
  });

  it('uses the days since the first record for «Todo»', () => {
    const stats = computeStats(records, 'all', TODAY);
    expect(stats.total).toBe(6);
    expect(stats.rangeDays).toBe(30);
    expect(stats.activeDays).toBe(5);
  });

  it('is empty-safe', () => {
    expect(computeStats([], 'all', TODAY)).toEqual({
      total: 0,
      completed: 0,
      completedPercentage: 0,
      minutes: 0,
      activeDays: 0,
      rangeDays: 0,
    });
    expect(computeStats([], '30d', TODAY).rangeDays).toBe(30);
  });
});

describe('day groups', () => {
  const rec = (id: number, performedAt: string): ActivityRecord => ({
    id,
    userId: 3,
    breakId: 1,
    performedAt,
    completed: true,
    actualDurationMinutes: 3,
  });

  it('labels today, yesterday and older days', () => {
    expect(dayLabel('2026-12-05', TODAY)).toBe('Hoy');
    expect(dayLabel('2026-12-04', TODAY)).toBe('Ayer');
    expect(dayLabel('2026-12-02', TODAY)).toBe('miércoles 2 de diciembre');
  });

  it('groups consecutive records by Bogotá day', () => {
    const groups = groupByDay(
      [
        rec(1, '2026-12-05T14:30:00.000Z'),
        rec(2, '2026-12-05T13:00:00.000Z'),
        // 02:00 UTC is still the previous day in Bogotá.
        rec(3, '2026-12-05T02:00:00.000Z'),
      ],
      TODAY,
    );
    expect(groups.map((g) => [g.day, g.label, g.records.length])).toEqual([
      ['2026-12-05', 'Hoy', 2],
      ['2026-12-04', 'Ayer', 1],
    ]);
  });
});
