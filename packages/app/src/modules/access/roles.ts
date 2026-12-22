/** Catalog group that grants access to every NH44 application. */
export const ADMIN_GROUP_REF = 'group:default/admins';

/** Catalog user that is the NH44 portal administrator. */
export const ADMIN_USER_REF = 'user:default/nd_pavithra';

/** True when the signed-in identity is the portal admin. */
export function isNh44Admin(identity?: {
  userEntityRef?: string;
  ownershipEntityRefs?: string[];
}): boolean {
  if (!identity) {
    return false;
  }
  if (identity.userEntityRef === ADMIN_USER_REF) {
    return true;
  }
  return (identity.ownershipEntityRefs ?? []).includes(ADMIN_GROUP_REF);
}
