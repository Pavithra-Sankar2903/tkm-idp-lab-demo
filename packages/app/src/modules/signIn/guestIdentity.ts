import {
  BackstageIdentityResponse,
  DiscoveryApi,
  IdentityApi,
  ProfileInfo,
} from '@backstage/core-plugin-api';

type GuestSession = {
  profile: ProfileInfo;
  backstageIdentity: BackstageIdentityResponse;
};

/**
 * Guest IdentityApi that talks to /api/auth/guest/refresh
 * (same flow as Backstage's built-in guest provider).
 */
export class GuestIdentity implements IdentityApi {
  private session?: GuestSession;
  private pending?: Promise<GuestSession>;

  constructor(private readonly discoveryApi: DiscoveryApi) {}

  private async loadSession(): Promise<GuestSession> {
    if (this.session) {
      return this.session;
    }
    if (this.pending) {
      return this.pending;
    }

    this.pending = (async () => {
      const baseUrl = await this.discoveryApi.getBaseUrl('auth');
      const response = await fetch(`${baseUrl}/guest/refresh`, {
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const body = await response.text();
      const contentType = response.headers.get('content-type') || '';

      // HTML means discovery pointed at the webpack UI host, not the backend.
      if (
        !contentType.includes('application/json') ||
        body.trimStart().startsWith('<!')
      ) {
        throw new Error(
          `Guest auth returned HTML instead of JSON from ${baseUrl}/guest/refresh. ` +
            `Check APP_BASE_URL / nginx proxy so /api/* reaches the Backstage backend.`,
        );
      }

      if (!response.ok) {
        throw new Error(
          `Guest sign-in failed (${response.status}): ${body.slice(0, 200)}`,
        );
      }

      const data = JSON.parse(body) as GuestSession;
      this.session = data;
      return data;
    })();

    try {
      return await this.pending;
    } finally {
      this.pending = undefined;
    }
  }

  /** Prime the session before handing the identity to the app. */
  async start() {
    await this.loadSession();
  }

  getUserId() {
    const ref = this.session?.backstageIdentity.identity.userEntityRef ?? '';
    const match = /^([^:/]+:)?([^:/]+\/)?([^:/]+)$/.exec(ref);
    return match?.[3] ?? 'guest';
  }

  async getIdToken() {
    const session = await this.loadSession();
    return session.backstageIdentity.token;
  }

  getProfile() {
    return (
      this.session?.profile ?? {
        displayName: 'Guest',
        email: 'guest@example.com',
      }
    );
  }

  async getProfileInfo() {
    const session = await this.loadSession();
    return (
      session.profile ?? {
        displayName: 'Guest',
        email: 'guest@example.com',
      }
    );
  }

  async getBackstageIdentity() {
    const session = await this.loadSession();
    return session.backstageIdentity.identity;
  }

  async getCredentials() {
    const session = await this.loadSession();
    return { token: session.backstageIdentity.token };
  }

  async signOut() {
    this.session = undefined;
  }
}
