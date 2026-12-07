import {
  Organization,
  OrganizationCreateRequest,
  OrganizationUpdateRequest,
  User,
} from '@shared/models';
import { matchesQuery } from '../../shared-admin/data-access/text-search';

/** Active users per organization id (the API has no such count; it comes from `GET /users`). */
export function countActiveUsersByOrganization(users: readonly User[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const user of users) {
    if (!user.active || user.organizationId === undefined) continue;
    counts.set(user.organizationId, (counts.get(user.organizationId) ?? 0) + 1);
  }
  return counts;
}

/** Search by name or NIT. */
export function filterOrganizations(
  organizations: readonly Organization[],
  query: string,
): Organization[] {
  return organizations.filter((org) => matchesQuery(query, [org.name, org.taxId, org.sector]));
}

export interface OrganizationFormValue {
  name: string;
  taxId: string;
  sector: string;
  active: boolean;
}

/** Body of `POST /organizations`: the sector is omitted when empty. */
export function buildOrganizationCreate(value: OrganizationFormValue): OrganizationCreateRequest {
  const body: OrganizationCreateRequest = {
    name: value.name.trim(),
    taxId: value.taxId.trim(),
    active: value.active,
  };
  const sector = value.sector.trim();
  if (sector !== '') body.sector = sector;
  return body;
}

/** Body of `PUT /organizations/:id` with only what changed. */
export function buildOrganizationChanges(
  organization: Organization,
  value: OrganizationFormValue,
): OrganizationUpdateRequest {
  const changes: OrganizationUpdateRequest = {};
  const name = value.name.trim();
  const taxId = value.taxId.trim();
  const sector = value.sector.trim();
  if (name !== organization.name) changes.name = name;
  if (taxId !== organization.taxId) changes.taxId = taxId;
  // The API cannot empty a sector that was already set, so an empty value is never sent.
  if (sector !== '' && sector !== (organization.sector ?? '')) changes.sector = sector;
  if (value.active !== organization.active) changes.active = value.active;
  return changes;
}
