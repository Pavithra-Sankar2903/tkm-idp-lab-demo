import type { BackstageUserInfo } from '@backstage/backend-plugin-api';

/** Catalog group that grants access to every NH44 application. */
export const ADMIN_GROUP_REF = 'group:default/admins';

/** Catalog user that is the NH44 portal administrator. */
export const ADMIN_USER_REF = 'user:default/nd_pavithra';

/**
 * True when the signed-in identity is the portal admin.
 * Group membership is preferred; the named admin user is a fallback.
 */
export function isNh44Admin(user?: Pick<BackstageUserInfo, 'userEntityRef' | 'ownershipEntityRefs'>): boolean {
  if (!user) {
    return false;
  }
  if (user.userEntityRef === ADMIN_USER_REF) {
    return true;
  }
  return (user.ownershipEntityRefs ?? []).includes(ADMIN_GROUP_REF);
}

/** Normalize a GitHub owner/repo pair for ownership comparisons. */
export function toRepoSlug(owner: string, repo: string): string {
  return `${owner}/${repo}`.trim().toLowerCase();
}
