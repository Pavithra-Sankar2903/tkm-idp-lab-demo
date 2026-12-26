import type { BackstageUserInfo } from '@backstage/backend-plugin-api';

/** Catalog group that grants access to every NH44 application. */
export const ADMIN_GROUP_REF = 'group:default/admins';

/** Catalog user that is the NH44 portal administrator. */
export const ADMIN_USER_REF = 'user:default/nd_pavithra';

const ADMIN_USER_NAME = 'nd_pavithra';
const ADMIN_GROUP_NAME = 'admins';

/**
 * Identity issued by the auth guest provider. That provider only runs when
 * auth.providers.guest is set (local development), so it never exists on EKS.
 */
export const GUEST_USER_REF = 'user:development/guest';

function isGuestRef(ref?: string): boolean {
  return ref?.toLowerCase() === GUEST_USER_REF;
}

/** Return the entity name from a Backstage ref, ignoring kind and namespace. */
function entityName(ref?: string): string | undefined {
  if (!ref) {
    return undefined;
  }
  const slash = ref.lastIndexOf('/');
  return (slash >= 0 ? ref.slice(slash + 1) : ref).toLowerCase();
}

/** Return the entity kind from a Backstage ref such as user:default/name. */
function entityKind(ref?: string): string | undefined {
  if (!ref) {
    return undefined;
  }
  const colon = ref.indexOf(':');
  return (colon >= 0 ? ref.slice(0, colon) : 'user').toLowerCase();
}

/**
 * True when the signed-in identity is the portal admin.
 * Matches the named admin user or admins group in any namespace.
 */
export function isNh44Admin(
  user?: Pick<BackstageUserInfo, 'userEntityRef' | 'ownershipEntityRefs'>,
): boolean {
  if (!user) {
    return false;
  }

  if (isGuestRef(user.userEntityRef)) {
    return true;
  }

  if (
    entityKind(user.userEntityRef) === 'user' &&
    entityName(user.userEntityRef) === ADMIN_USER_NAME
  ) {
    return true;
  }

  return (user.ownershipEntityRefs ?? []).some(ref => {
    const kind = entityKind(ref);
    const name = entityName(ref);
    return (
      (kind === 'user' && name === ADMIN_USER_NAME) ||
      (kind === 'group' && name === ADMIN_GROUP_NAME)
    );
  });
}

/** Normalize a GitHub owner/repo pair for ownership comparisons. */
export function toRepoSlug(owner: string, repo: string): string {
  return `${owner}/${repo}`.trim().toLowerCase();
}
