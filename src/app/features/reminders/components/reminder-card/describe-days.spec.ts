import { describeDays } from './describe-days';

describe('describeDays', () => {
  it.each([
    [['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], 'Lunes a viernes'],
    [['tuesday', 'thursday'], 'Martes y jueves'],
    [['saturday'], 'Sábado'],
    [['monday', 'wednesday', 'friday'], 'Lunes, miércoles y viernes'],
    [['saturday', 'sunday'], 'Sábado y domingo'],
    [['friday', 'monday', 'tuesday'], 'Lunes, martes y viernes'],
    [['wednesday', 'thursday', 'friday'], 'Miércoles a viernes'],
    [
      ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
      'Todos los días',
    ],
    [[], 'Sin días'],
  ] as const)('%j → %s', (days, expected) => {
    expect(describeDays([...days])).toBe(expected);
  });
});
