import { Organization, User } from '@shared/models';
import {
  buildOrganizationChanges,
  buildOrganizationCreate,
  countActiveUsersByOrganization,
  filterOrganizations,
} from './organization-rules';

const user = (id: number, over: Partial<User> = {}): User => ({
  id,
  name: 'Ana Torres',
  email: `u${id}@example.com`,
  roleId: 1,
  role: 'user',
  healthLevel: 'low',
  active: true,
  ...over,
});
const acme: Organization = {
  id: 1,
  name: 'Acme Colombia',
  taxId: '900123456-8',
  sector: 'Tecnologia',
  active: true,
};
const base = { name: 'Acme Colombia', taxId: '900123456-8', sector: 'Tecnologia', active: true };

describe('countActiveUsersByOrganization', () => {
  it('counts only active users that belong to an organization', () => {
    const counts = countActiveUsersByOrganization([
      user(1, { organizationId: 1 }),
      user(2, { organizationId: 1 }),
      user(3, { organizationId: 1, active: false }),
      user(4, { organizationId: 2 }),
      user(5),
    ]);
    expect(counts.get(1)).toBe(2);
    expect(counts.get(2)).toBe(1);
    expect(counts.get(3)).toBeUndefined();
    expect(counts.size).toBe(2);
  });
});

describe('filterOrganizations', () => {
  const other: Organization = { id: 2, name: 'Clínica Norte', taxId: '860007386-1', active: true };
  it('searches by name or NIT, ignoring accents', () => {
    expect(filterOrganizations([acme, other], 'clinica').map((o) => o.id)).toEqual([2]);
    expect(filterOrganizations([acme, other], '900123').map((o) => o.id)).toEqual([1]);
    expect(filterOrganizations([acme, other], '')).toHaveLength(2);
  });
});

describe('organization bodies', () => {
  it('omits an empty sector on create', () => {
    expect(buildOrganizationCreate({ ...base, sector: ' ' })).toEqual({
      name: 'Acme Colombia',
      taxId: '900123456-8',
      active: true,
    });
    expect(buildOrganizationCreate(base).sector).toBe('Tecnologia');
  });

  it('sends only the changed fields on update', () => {
    expect(buildOrganizationChanges(acme, base)).toEqual({});
    expect(
      buildOrganizationChanges(acme, { ...base, taxId: '860007386-1', active: false }),
    ).toEqual({ taxId: '860007386-1', active: false });
  });

  it('never sends an emptied sector', () => {
    expect(buildOrganizationChanges(acme, { ...base, sector: '' })).toEqual({});
  });
});
