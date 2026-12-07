import { Role, RoleCreateRequest, RoleUpdateRequest } from '@shared/models';

/** `user` and `admin` always exist: they cannot be renamed or deactivated (guide §6.1). */
export const SYSTEM_ROLE_NAMES: readonly string[] = ['user', 'admin'];

export const isSystemRole = (role: Pick<Role, 'name'>): boolean =>
  SYSTEM_ROLE_NAMES.includes(role.name);

export interface RoleFormValue {
  name: string;
  description: string;
  active: boolean;
}

/** Body of `POST /roles`: the description is omitted when empty. */
export function buildRoleCreate(value: RoleFormValue): RoleCreateRequest {
  const body: RoleCreateRequest = { name: value.name.trim(), active: value.active };
  const description = value.description.trim();
  if (description !== '') body.description = description;
  return body;
}

/**
 * Body of `PUT /roles/:id` with only what changed. A system role never sends `name` or `active`
 * (the API answers 409), even if the form value was altered.
 */
export function buildRoleChanges(role: Role, value: RoleFormValue): RoleUpdateRequest {
  const changes: RoleUpdateRequest = {};
  const system = isSystemRole(role);
  const name = value.name.trim();
  const description = value.description.trim();
  if (!system && name !== role.name) changes.name = name;
  if (description !== (role.description ?? '')) changes.description = description;
  if (!system && value.active !== role.active) changes.active = value.active;
  return changes;
}
