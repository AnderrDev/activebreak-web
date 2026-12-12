import { Role } from '@shared/models';
import { buildRoleChanges, buildRoleCreate, isSystemRole } from './role-rules';

const custom: Role = { id: 3, name: 'wellness_manager', description: 'Bienestar', active: true };
const admin: Role = { id: 2, name: 'admin', description: 'Administra', active: true };

describe('role rules', () => {
  it('recognizes the system roles', () => {
    expect(isSystemRole({ name: 'user' })).toBe(true);
    expect(isSystemRole(admin)).toBe(true);
    expect(isSystemRole(custom)).toBe(false);
  });

  it('builds the create body without an empty description', () => {
    expect(
      buildRoleCreate({ name: ' wellness_manager ', description: '  ', active: true }),
    ).toEqual({
      name: 'wellness_manager',
      active: true,
    });
    expect(buildRoleCreate({ name: 'qa', description: 'Calidad', active: false })).toEqual({
      name: 'qa',
      description: 'Calidad',
      active: false,
    });
  });

  it('sends only the changed fields of a custom role', () => {
    expect(
      buildRoleChanges(custom, {
        name: 'wellness_manager',
        description: 'Bienestar',
        active: true,
      }),
    ).toEqual({});
    expect(
      buildRoleChanges(custom, { name: 'wellness_lead', description: 'Bienestar', active: false }),
    ).toEqual({ name: 'wellness_lead', active: false });
  });

  it('only lets a system role change its description', () => {
    expect(
      buildRoleChanges(admin, { name: 'otro', description: 'Nueva descripción', active: false }),
    ).toEqual({ description: 'Nueva descripción' });
    expect(
      buildRoleChanges(admin, { name: 'otro', description: 'Administra', active: false }),
    ).toEqual({});
  });
});
