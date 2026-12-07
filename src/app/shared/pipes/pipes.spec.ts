import {
  GoalStatusLabelPipe,
  GoalStatusVariantPipe,
  HealthLevelLabelPipe,
  IntensityLabelPipe,
  IntensityVariantPipe,
  MinutesPipe,
  RoleLabelPipe,
  WeekdayLabelPipe,
} from './index';

describe('intensity pipes', () => {
  it('label', () => {
    const pipe = new IntensityLabelPipe();
    expect(pipe.transform('low')).toBe('Baja');
    expect(pipe.transform('medium')).toBe('Media');
    expect(pipe.transform('high')).toBe('Alta');
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });

  it('variant', () => {
    const pipe = new IntensityVariantPipe();
    expect(pipe.transform('low')).toBe('success-subtle');
    expect(pipe.transform('medium')).toBe('warning-subtle');
    expect(pipe.transform('high')).toBe('danger-subtle');
    expect(pipe.transform(null)).toBe('secondary-subtle');
  });
});

describe('goal status pipes', () => {
  it('label', () => {
    const pipe = new GoalStatusLabelPipe();
    expect(pipe.transform('in_progress')).toBe('En curso');
    expect(pipe.transform('completed')).toBe('Cumplida');
    expect(pipe.transform('expired')).toBe('Vencida');
    expect(pipe.transform(null)).toBe('');
  });

  it('variant', () => {
    const pipe = new GoalStatusVariantPipe();
    expect(pipe.transform('in_progress')).toBe('primary-subtle');
    expect(pipe.transform('completed')).toBe('success');
    expect(pipe.transform('expired')).toBe('secondary-subtle');
    expect(pipe.transform(undefined)).toBe('secondary-subtle');
  });
});

describe('weekdayLabel', () => {
  const pipe = new WeekdayLabelPipe();

  it('long (default) and short formats', () => {
    expect(pipe.transform('monday')).toBe('Lunes');
    expect(pipe.transform('wednesday')).toBe('Miércoles');
    expect(pipe.transform('sunday', 'long')).toBe('Domingo');
    expect(pipe.transform('monday', 'short')).toBe('L');
    expect(pipe.transform('wednesday', 'short')).toBe('X');
    expect(pipe.transform('sunday', 'short')).toBe('D');
  });

  it('is empty without value', () => {
    expect(pipe.transform(null)).toBe('');
  });
});

describe('healthLevelLabel', () => {
  it('maps the levels', () => {
    const pipe = new HealthLevelLabelPipe();
    expect(pipe.transform('low')).toBe('Bajo');
    expect(pipe.transform('medium')).toBe('Medio');
    expect(pipe.transform('high')).toBe('Alto');
    expect(pipe.transform(null)).toBe('');
  });
});

describe('roleLabel', () => {
  it('translates system roles and keeps custom names', () => {
    const pipe = new RoleLabelPipe();
    expect(pipe.transform('user')).toBe('Usuario');
    expect(pipe.transform('admin')).toBe('Administrador');
    expect(pipe.transform('wellness_manager')).toBe('wellness_manager');
    expect(pipe.transform('')).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});

describe('minutes', () => {
  it('appends min', () => {
    const pipe = new MinutesPipe();
    expect(pipe.transform(5)).toBe('5 min');
    expect(pipe.transform(0)).toBe('0 min');
    expect(pipe.transform(null)).toBe('');
  });
});
