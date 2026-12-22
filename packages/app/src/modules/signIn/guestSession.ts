import type {
  BackstageUserIdentity,
  DiscoveryApi,
  IdentityApi,
  ProfileInfo,
} from '@backstage/core-plugin-api';

type GuestRefreshResponse = {
  profile: ProfileInfo;
  backstageIdentity: {
    token: string;
    identity: BackstageUserIdentity;
  };
};

/**
 * IdentityApi backed by the auth backend guest provider session cookie.
 */
class GuestSessionIdentity implements IdentityApi {
  constructor(private readonly session: GuestRefreshResponse) {}

  getUserId() {
    const ref = this.session.backstageIdentity.identity.userEntityRef;
    const match = /^([^:/]+:)?([^:/]+\/)?([^:/]+)$/.exec(ref);
    if (!match) {
      throw new TypeError(`Invalid user entity reference "${ref}"`);
    }
    return match[3];
  }

  async getProfileInfo() {
    return this.session.profile;
  }

  async getBackstageIdentity() {
    return this.session.backstageIdentity.identity;
  }

  async getCredentials() {
    return { token: this.session.backstageIdentity.token };
  }

  async signOut() {
    // Guest sessions end when the browser cookie/storage is cleared.
  }
}

const GUEST_SESSION_KEY = 'nh44.guest.signedIn';

export function markGuestSignedIn() {
  window.localStorage.setItem(GUEST_SESSION_KEY, 'true');
}

export function hasGuestSignedIn() {
  return window.localStorage.getItem(GUEST_SESSION_KEY) === 'true';
}

/**
 * Starts or restores a Backstage guest session via /api/auth/guest/refresh.
 * Returns undefined when no guest session can be created.
 */
export async function startGuestSession(
  discoveryApi: DiscoveryApi,
  options?: { optional?: boolean },
): Promise<IdentityApi | undefined> {
  const baseUrl = await discoveryApi.getBaseUrl('auth');
  const response = await fetch(`${baseUrl}/guest/refresh`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });

  if (!response.ok) {
    if (options?.optional) {
      return undefined;
    }
    const body = await response.text();
    throw new Error(
      `Guest sign-in failed (${response.status}). Enable auth.providers.guest and the guest auth backend module. ${body}`,
    );
  }

  const session = (await response.json()) as GuestRefreshResponse;
  if (!session?.backstageIdentity?.token) {
    if (options?.optional) {
      return undefined;
    }
    throw new Error('Guest sign-in did not return a Backstage identity token.');
  }

  return new GuestSessionIdentity(session);
}
