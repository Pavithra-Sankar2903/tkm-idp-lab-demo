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
    // Clear the restore flag so the sign-in page does not recreate the guest session.
    markSignedOut();
  }
}

const GUEST_SESSION_KEY = 'nh44.guest.signedIn';
const SIGNED_OUT_KEY = 'nh44.signedOut';

/** Remember that this browser chose a guest session. */
export function markGuestSignedIn() {
  window.localStorage.setItem(GUEST_SESSION_KEY, 'true');
  clearSignedOut();
}

/** True when a previous guest sign-in should be restored on reload. */
export function hasGuestSignedIn() {
  return window.localStorage.getItem(GUEST_SESSION_KEY) === 'true';
}

/**
 * Record an explicit sign-out so reload does not restore guest or Microsoft.
 * sessionStorage keeps the flag for this tab until the user signs in again.
 */
export function markSignedOut() {
  window.localStorage.removeItem(GUEST_SESSION_KEY);
  window.sessionStorage.setItem(SIGNED_OUT_KEY, 'true');
}

/** True after Sign Out until the user starts a new sign-in. */
export function hasSignedOut() {
  return window.sessionStorage.getItem(SIGNED_OUT_KEY) === 'true';
}

/** Allow session restore again after a successful explicit sign-in. */
export function clearSignedOut() {
  window.sessionStorage.removeItem(SIGNED_OUT_KEY);
}

/**
 * Wrap a Backstage auth API so Sign Out also blocks automatic session restore.
 * A Proxy keeps class methods such as getBackstageIdentity on the original API.
 */
export function withNh44SignOut<T extends { signOut(): Promise<void> }>(
  authApi: T,
): T {
  return new Proxy(authApi, {
    get(target, property, receiver) {
      if (property === 'signOut') {
        return async () => {
          markSignedOut();
          await target.signOut();
        };
      }
      const value = Reflect.get(target, property, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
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
