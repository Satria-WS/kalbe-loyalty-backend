import { User } from '@prisma/client';

// Fields that are safe to send when a user logs in or asks for their own profile.
export function toUserProfile<
  T extends Pick<User, 'id' | 'first_name' | 'last_name' | 'address' | 'email'> & {
    roles: unknown;
    company: unknown;
  },
>(user: T) {
  const { id, first_name, last_name, address, email, roles, company } = user;
  return { id, first_name, last_name, address, email, roles, company };
}

// Removes sensitive fields from a full user record (used by admin endpoints).
export function removeSensitiveFields<T extends { password?: unknown; tokenVersion?: unknown }>(
  user: T,
): Omit<T, 'password' | 'tokenVersion'> {
  const safe = { ...user };
  delete safe.password;
  delete safe.tokenVersion;
  return safe;
}
