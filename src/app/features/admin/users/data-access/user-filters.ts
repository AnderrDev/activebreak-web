import { Organization, User, UserUpdateRequest } from '@shared/models';
import { matchesQuery } from '../../shared-admin/data-access/text-search';

/** Search by name or email (client side) and optionally keep only active users. */
export function filterUsers(users: readonly User[], query: string, onlyActive: boolean): User[] {
  return users.filter(
    (user) => (!onlyActive || user.active) && matchesQuery(query, [user.name, user.email]),
  );
}

/** Values of the admin edit form. `organizationId` is `null` while the user has none. */
export interface UserEditValue {
  roleId: number;
  organizationId: number | null;
  active: boolean;
}

/**
 * Only the admin fields that changed. The API cannot remove an organization (no `null`), so an
 * empty selection is never sent.
 */
export function buildUserChanges(user: User, value: UserEditValue): UserUpdateRequest {
  const changes: UserUpdateRequest = {};
  if (value.roleId !== user.roleId) changes.roleId = value.roleId;
  if (value.organizationId !== null && value.organizationId !== user.organizationId) {
    changes.organizationId = value.organizationId;
  }
  if (value.active !== user.active) changes.active = value.active;
  return changes;
}

/** Name of the organization of a user, or null when there is none (or it is not listed). */
export function organizationNameOf(
  user: User,
  organizations: readonly Organization[],
): string | null {
  if (user.organizationId === undefined) return null;
  return organizations.find((item) => item.id === user.organizationId)?.name ?? null;
}
