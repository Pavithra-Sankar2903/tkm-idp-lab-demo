import { AuthorizeResult } from '@backstage/plugin-permission-common';
import {
  catalogEntityCreatePermission,
  catalogEntityReadPermission,
} from '@backstage/plugin-catalog-common/alpha';
import { Nh44PermissionPolicy } from './Nh44PermissionPolicy';
import {
  ADMIN_GROUP_REF,
  ADMIN_USER_REF,
  GUEST_USER_REF,
  isNh44Admin,
} from './roles';

const policy = new Nh44PermissionPolicy();

const adminUser = {
  credentials: {} as any,
  info: {
    userEntityRef: ADMIN_USER_REF,
    ownershipEntityRefs: [ADMIN_USER_REF, ADMIN_GROUP_REF],
  },
};

const ownerUser = {
  credentials: {} as any,
  info: {
    userEntityRef: 'user:default/pavithra_shivalingappa',
    ownershipEntityRefs: [
      'user:default/pavithra_shivalingappa',
      'group:default/application-owners',
    ],
  },
};

describe('isNh44Admin', () => {
  it('treats nd_pavithra and the admins group as admin', () => {
    expect(isNh44Admin(adminUser.info)).toBe(true);
    expect(
      isNh44Admin({
        userEntityRef: 'user:default/someone',
        ownershipEntityRefs: [ADMIN_GROUP_REF],
      }),
    ).toBe(true);
    expect(
      isNh44Admin({
        userEntityRef: 'user:production/nd_pavithra',
        ownershipEntityRefs: ['user:production/nd_pavithra'],
      }),
    ).toBe(true);
  });

  it('does not treat application owners as admin', () => {
    expect(isNh44Admin(ownerUser.info)).toBe(false);
  });

  it('treats the local guest provider identity as admin', () => {
    expect(
      isNh44Admin({
        userEntityRef: GUEST_USER_REF,
        ownershipEntityRefs: [GUEST_USER_REF],
      }),
    ).toBe(true);
    expect(
      isNh44Admin({
        userEntityRef: 'user:default/guest',
        ownershipEntityRefs: ['user:default/guest'],
      }),
    ).toBe(false);
  });
});

describe('Nh44PermissionPolicy', () => {
  it('allows admins to read every catalog entity', async () => {
    await expect(
      policy.handle({ permission: catalogEntityReadPermission }, adminUser),
    ).resolves.toEqual({ result: AuthorizeResult.ALLOW });
  });

  it('limits owners to entities they own plus shared catalog kinds', async () => {
    const decision = await policy.handle(
      { permission: catalogEntityReadPermission },
      ownerUser,
    );
    expect(decision.result).toBe(AuthorizeResult.CONDITIONAL);
  });

  it('denies catalog registration for non-admin users', async () => {
    await expect(
      policy.handle({ permission: catalogEntityCreatePermission }, ownerUser),
    ).resolves.toEqual({ result: AuthorizeResult.DENY });
  });

  it('denies scaffolder access for non-admin users', async () => {
    await expect(
      policy.handle(
        {
          permission: {
            type: 'basic',
            name: 'scaffolder.template.read',
            attributes: { action: 'read' },
          },
        },
        ownerUser,
      ),
    ).resolves.toEqual({ result: AuthorizeResult.DENY });
  });

  it('allows backend service calls that have no user identity', async () => {
    await expect(
      policy.handle({ permission: catalogEntityReadPermission }),
    ).resolves.toEqual({ result: AuthorizeResult.ALLOW });
  });
});
