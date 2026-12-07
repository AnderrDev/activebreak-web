import { User } from '@shared/models';
import { buildProfileChanges, hasChanges } from './profile-changes';

const user: User = {
  id: 1,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'medium',
  active: true,
};
const same = {
  name: 'Ana Torres',
  email: 'ana@example.com',
  healthLevel: 'medium' as const,
  password: '',
};

describe('buildProfileChanges', () => {
  it('returns nothing when no field changed', () => {
    const changes = buildProfileChanges(user, same);
    expect(changes).toEqual({});
    expect(hasChanges(changes)).toBe(false);
  });

  it('ignores whitespace and email case', () => {
    expect(
      buildProfileChanges(user, { ...same, name: '  Ana Torres ', email: ' ANA@example.com ' }),
    ).toEqual({});
  });

  it('sends only the fields that changed', () => {
    expect(buildProfileChanges(user, { ...same, name: 'Ana María Torres' })).toEqual({
      name: 'Ana María Torres',
    });
    expect(buildProfileChanges(user, { ...same, healthLevel: 'high' })).toEqual({
      healthLevel: 'high',
    });
    expect(buildProfileChanges(user, { ...same, email: 'nueva@example.com' })).toEqual({
      email: 'nueva@example.com',
    });
  });

  it('adds the password only when typed', () => {
    const changes = buildProfileChanges(user, { ...same, password: 'Pausas2026' });
    expect(changes).toEqual({ password: 'Pausas2026' });
    expect(hasChanges(changes)).toBe(true);
  });

  it('never sends admin-only fields', () => {
    const changes = buildProfileChanges(user, {
      name: 'Otro Nombre',
      email: 'o@e.com',
      healthLevel: 'low',
      password: 'Abcdefg1',
    });
    expect(Object.keys(changes)).not.toContain('roleId');
    expect(Object.keys(changes)).not.toContain('active');
    expect(Object.keys(changes)).not.toContain('organizationId');
  });
});
