import { Organization, User } from '@shared/models';
import { buildUserChanges, filterUsers, organizationNameOf } from './user-filters';

const make = (id: number, over: Partial<User> = {}): User => ({
  id,
  name: `Usuario Numero${id}`,
  email: `u${id}@example.com`,
  roleId: 1,
  role: 'user',
  healthLevel: 'low',
  active: true,
  ...over,
});
const users = [
  make(1, { name: 'María Gómez', email: 'maria@example.com' }),
  make(2, { name: 'Pedro Díaz', email: 'pedro@corp.com', active: false }),
  make(3, { name: 'Laura Ruiz', email: 'laura@corp.com' }),
];

describe('filterUsers', () => {
  it('searches by name (ignoring accents) or email', () => {
    expect(filterUsers(users, 'maria', false).map((u) => u.id)).toEqual([1]);
    expect(filterUsers(users, 'CORP', false).map((u) => u.id)).toEqual([2, 3]);
  });

  it('keeps only active users on demand', () => {
    expect(filterUsers(users, '', true).map((u) => u.id)).toEqual([1, 3]);
    expect(filterUsers(users, 'corp', true).map((u) => u.id)).toEqual([3]);
  });
});

describe('buildUserChanges', () => {
  const user = make(1, { roleId: 1, organizationId: 5 });

  it('sends nothing when nothing changed', () => {
    expect(buildUserChanges(user, { roleId: 1, organizationId: 5, active: true })).toEqual({});
  });

  it('sends only the admin fields that changed', () => {
    expect(buildUserChanges(user, { roleId: 2, organizationId: 5, active: true })).toEqual({
      roleId: 2,
    });
    expect(buildUserChanges(user, { roleId: 1, organizationId: 9, active: false })).toEqual({
      organizationId: 9,
      active: false,
    });
  });

  it('never sends a null organization (the API cannot remove it)', () => {
    expect(buildUserChanges(user, { roleId: 1, organizationId: null, active: true })).toEqual({});
  });

  it('never sends name or email', () => {
    const changes = buildUserChanges(user, { roleId: 2, organizationId: 9, active: false });
    expect(Object.keys(changes)).not.toContain('name');
    expect(Object.keys(changes)).not.toContain('email');
  });
});

describe('organizationNameOf', () => {
  const orgs: Organization[] = [{ id: 5, name: 'Acme', taxId: '900123456-8', active: true }];
  it('resolves the name, or null when there is none or it is unknown', () => {
    expect(organizationNameOf(make(1, { organizationId: 5 }), orgs)).toBe('Acme');
    expect(organizationNameOf(make(1), orgs)).toBeNull();
    expect(organizationNameOf(make(1, { organizationId: 99 }), orgs)).toBeNull();
  });
});
