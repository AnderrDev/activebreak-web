import { HealthLevel, User, UserUpdateRequest } from '@shared/models';

/** Values of the profile form. An empty `password` means «do not change it». */
export interface ProfileFormValue {
  name: string;
  email: string;
  healthLevel: HealthLevel;
  password: string;
}

/**
 * Only the fields that differ from the saved user (guide §10.2: PUT is partial and an empty body
 * is a 400). Name and email are trimmed; the API stores the email in lowercase, so it is
 * compared in lowercase to avoid a false change.
 */
export function buildProfileChanges(user: User, value: ProfileFormValue): UserUpdateRequest {
  const changes: UserUpdateRequest = {};
  const name = value.name.trim();
  const email = value.email.trim();
  if (name !== user.name) changes.name = name;
  if (email.toLowerCase() !== user.email.toLowerCase()) changes.email = email;
  if (value.healthLevel !== user.healthLevel) changes.healthLevel = value.healthLevel;
  if (value.password !== '') changes.password = value.password;
  return changes;
}

export const hasChanges = (changes: UserUpdateRequest): boolean => Object.keys(changes).length > 0;
