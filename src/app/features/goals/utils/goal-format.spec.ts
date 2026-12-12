import {
  canEditGoal,
  formatGoalRange,
  goalCardTitle,
  goalProgressText,
  goalTitle,
} from './goal-format';

describe('goal-format', () => {
  it('formats a range inside one month', () => {
    expect(formatGoalRange('2026-12-01', '2026-12-07')).toBe('1 – 7 dic 2026');
  });

  it('formats a range across months and years', () => {
    expect(formatGoalRange('2026-11-24', '2026-12-02')).toBe('24 nov – 2 dic 2026');
    expect(formatGoalRange('2026-12-30', '2027-01-05')).toBe('30 dic 2026 – 5 ene 2027');
  });

  it('formats a one-day goal', () => {
    expect(formatGoalRange('2026-12-05', '2026-12-05')).toBe('5 dic 2026');
  });

  it('only lets active goals in progress be edited', () => {
    expect(canEditGoal({ status: 'in_progress', active: true })).toBe(true);
    expect(canEditGoal({ status: 'completed', active: true })).toBe(false);
    expect(canEditGoal({ status: 'expired', active: true })).toBe(false);
    expect(canEditGoal({ status: 'in_progress', active: false })).toBe(false);
  });

  it('builds the title with the right plural', () => {
    expect(goalTitle(1)).toBe('1 pausa completada');
    expect(goalTitle(10)).toBe('10 pausas completadas');
  });

  it('names the card after the target, never the progress (M-16)', () => {
    expect(goalCardTitle(1)).toBe('Meta: 1 pausa');
    expect(goalCardTitle(5)).toBe('Meta: 5 pausas');
  });

  it('reads the progress line with the right plural', () => {
    expect(goalProgressText(1, 100)).toBe('1 completada · 100 %');
    expect(goalProgressText(3, 60)).toBe('3 completadas · 60 %');
    expect(goalProgressText(0, 0)).toBe('0 completadas · 0 %');
  });
});
