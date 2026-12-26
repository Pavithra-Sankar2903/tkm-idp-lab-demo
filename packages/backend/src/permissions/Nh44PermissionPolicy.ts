import {
  AuthorizeResult,
  isPermission,
  isResourcePermission,
  type PolicyDecision,
} from '@backstage/plugin-permission-common';
import type {
  PermissionPolicy,
  PolicyQuery,
  PolicyQueryUser,
} from '@backstage/plugin-permission-node';
import {
  catalogConditions,
  createCatalogConditionalDecision,
} from '@backstage/plugin-catalog-backend/alpha';
import {
  catalogEntityCreatePermission,
  catalogEntityReadPermission,
  catalogLocationAnalyzePermission,
  catalogLocationCreatePermission,
  catalogLocationDeletePermission,
  RESOURCE_TYPE_CATALOG_ENTITY,
} from '@backstage/plugin-catalog-common/alpha';
import { isNh44Admin } from './roles';

/** Catalog kinds every signed-in user may read so owner names and templates resolve. */
const SHARED_CATALOG_KINDS = ['User', 'Group', 'Template', 'Location'];

/** Permissions that add, register, or remove catalog applications. */
const ADMIN_CATALOG_WRITE_PERMISSIONS = [
  catalogEntityCreatePermission,
  catalogLocationCreatePermission,
  catalogLocationAnalyzePermission,
  catalogLocationDeletePermission,
];

/**
 * NH44 permission policy:
 * - nd_pavithra / group admins can access every application
 * - other users can read only catalog entities they own
 * - onboarding, register, and scaffolder writes stay admin-only
 */
export class Nh44PermissionPolicy implements PermissionPolicy {
  async handle(
    request: PolicyQuery,
    user?: PolicyQueryUser,
  ): Promise<PolicyDecision> {
    // Catalog processors and other backend services must keep working.
    if (!user) {
      return { result: AuthorizeResult.ALLOW };
    }

    if (isNh44Admin(user.info)) {
      return { result: AuthorizeResult.ALLOW };
    }

    if (isPermission(request.permission, catalogEntityReadPermission)) {
      return createCatalogConditionalDecision(request.permission, {
        anyOf: [
          catalogConditions.isEntityOwner({
            claims: user.info.ownershipEntityRefs,
          }),
          catalogConditions.isEntityKind({ kinds: SHARED_CATALOG_KINDS }),
        ],
      });
    }

    if (
      ADMIN_CATALOG_WRITE_PERMISSIONS.some(permission =>
        isPermission(request.permission, permission),
      )
    ) {
      return { result: AuthorizeResult.DENY };
    }

    if (
      isResourcePermission(request.permission, RESOURCE_TYPE_CATALOG_ENTITY) &&
      request.permission.attributes.action !== 'read'
    ) {
      return { result: AuthorizeResult.DENY };
    }

    // Creating software, listing templates, and running tasks stay admin-only.
    if (request.permission.name.startsWith('scaffolder.')) {
      return { result: AuthorizeResult.DENY };
    }

    return { result: AuthorizeResult.ALLOW };
  }
}
