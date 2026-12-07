import { countLabel } from './count-label';

describe('countLabel', () => {
  it('uses the singular for one and the plural otherwise', () => {
    expect(countLabel(1, 'usuario', 'usuarios')).toBe('1 usuario');
    expect(countLabel(0, 'usuario', 'usuarios')).toBe('0 usuarios');
    expect(countLabel(24, 'usuario', 'usuarios')).toBe('24 usuarios');
  });
});
