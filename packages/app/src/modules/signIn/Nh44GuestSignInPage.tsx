import { useCallback, useEffect, useRef, useState } from 'react';
import { UserIdentity } from '@backstage/core-components';
import {
  SignInPageProps,
  configApiRef,
  discoveryApiRef,
  microsoftAuthApiRef,
  useApi,
  type BackstageIdentityApi,
  type ProfileInfoApi,
  type SessionApi,
} from '@backstage/core-plugin-api';
import {
  clearSignedOut,
  hasGuestSignedIn,
  hasSignedOut,
  markGuestSignedIn,
  startGuestSession,
  withNh44SignOut,
} from './guestSession';
import './nh44Login.css';

const SLIDES = [
  {
    kicker: 'Internal Developer Portal',
    title: 'One portal for the developer journey.',
    body: 'NH44 IDP is the Internal Developer Portal. Cloud applications, one sign-in door, and the tools already connected: GitHub, Actions, Argo CD, AWS, Grafana, CodeQL, Jira, and Confluence.',
    facts: [
      ['14', 'Applications in the assessed portfolio'],
      ['1', 'Pilot to prove the path — qprms'],
      ['0', 'Tokens typed into this portal'],
    ],
  },
  {
    kicker: 'Golden path',
    title: 'Onboard a service without leaving the catalog.',
    body: 'Single existing repository, a new service from a template, a filled spreadsheet, or a multi-select from the GitHub organization. Assessment is rule-based. Integrations are autofetched from plugins the portal has already configured.',
    facts: [
      ['Single', 'Existing repo or new template'],
      ['Bulk', 'Excel, CSV, or GitHub org'],
      ['EKS', 'Primary golden path, Lambda where that is the target'],
    ],
  },
  {
    kicker: 'Stay inside NH44',
    title: 'Review, ship, and watch from here.',
    body: 'Read the repository, approve a pull request, inspect Actions logs, sync Argo CD, move a Jira ticket, read Confluence, and watch Grafana-style signals. The developer does not need a second tab.',
    facts: [
      ['Code', 'Read-only file explorer'],
      ['Delivery', 'Actions and Argo CD'],
      ['Signals', 'Grafana and OpenTelemetry'],
    ],
  },
  {
    kicker: 'Access and trail',
    title: 'Roles at module level. A trail for every change.',
    body: 'Sign in with Microsoft Entra ID. Groups and roles grant create, read, update, and delete per area. The audit trail records who did what, including the role they were viewing as.',
    facts: [
      ['CRUD', 'Per module, not a single switch'],
      ['Groups', 'Assign people, inherit a role'],
      ['Audit', 'Sign-in through sync'],
    ],
  },
] as const;

const TERMS = [
  'This portal is for authorized users of the Internal Developer Portal.',
  'Catalog data and integrations use backend configuration — do not paste production secrets into the UI.',
  'Access follows the Microsoft Entra identity you are signed in as.',
];

const PRIVACY = [
  'Microsoft Entra ID authenticates you through your organization tenant.',
  'Integration tokens stay on the server; this page does not collect passwords.',
  'Clearing browser storage ends the local session.',
];

type SignInAuthApi = BackstageIdentityApi & ProfileInfoApi & SessionApi;

/**
 * Completes Backstage sign-in from an auth API identity + profile pair.
 */
async function completeSignIn(
  authApi: SignInAuthApi,
  onSignInSuccess: SignInPageProps['onSignInSuccess'],
  options?: { optional?: boolean; instantPopup?: boolean },
) {
  const identityResponse = await authApi.getBackstageIdentity(options);
  if (!identityResponse) {
    return false;
  }
  const profile = await authApi.getProfile();
  onSignInSuccess(
    UserIdentity.create({
      identity: identityResponse.identity,
      profile,
      authApi: withNh44SignOut(authApi),
    }),
  );
  return true;
}

/**
 * NH44 branded sign-in screen — guest locally, Microsoft Entra ID otherwise.
 */
export const Nh44GuestSignInPage = ({ onSignInSuccess }: SignInPageProps) => {
  const configApi = useApi(configApiRef);
  const discoveryApi = useApi(discoveryApiRef);
  const microsoftAuthApi = useApi(microsoftAuthApiRef);
  const guestEnabled = Boolean(
    configApi.getOptionalConfig('auth.providers.guest'),
  );
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialog, setDialog] = useState<{
    title: string;
    paragraphs: string[];
  } | null>(null);
  const paused = useRef(false);
  const restored = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (paused.current) {
        return;
      }
      setIndex(current => (current + 1) % SLIDES.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (dialog) {
      dialogRef.current?.showModal();
    }
  }, [dialog]);

  // Restore an existing guest or Microsoft session after popup / page reload.
  useEffect(() => {
    if (restored.current) {
      return;
    }
    restored.current = true;
    let cancelled = false;

    (async () => {
      try {
        // Stay on the sign-in screen after an explicit Sign Out.
        if (hasSignedOut()) {
          return;
        }
        // Restore guest only after an explicit Continue as guest click.
        if (guestEnabled && hasGuestSignedIn()) {
          const guestIdentity = await startGuestSession(discoveryApi, {
            optional: true,
          });
          if (guestIdentity && !cancelled) {
            onSignInSuccess(withNh44SignOut(guestIdentity));
            return;
          }
          if (cancelled) {
            return;
          }
        }

        await completeSignIn(
          microsoftAuthApi,
          identity => {
            if (!cancelled) {
              onSignInSuccess(identity);
            }
          },
          { optional: true },
        );
      } catch {
        // No prior session — stay on the sign-in screen.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [discoveryApi, guestEnabled, microsoftAuthApi, onSignInSuccess]);

  const openLegal = (title: string, paragraphs: string[]) => {
    setDialog({ title, paragraphs });
  };

  const closeLegal = () => {
    dialogRef.current?.close();
    setDialog(null);
  };

  const signInGuest = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const guestIdentity = await startGuestSession(discoveryApi);
      if (!guestIdentity) {
        throw new Error(
          'Guest sign-in did not return a Backstage identity. Check auth.providers.guest in app-config.local.yaml.',
        );
      }
      markGuestSignedIn();
      onSignInSuccess(withNh44SignOut(guestIdentity));
    } catch (err: any) {
      setError(err?.message || String(err));
      setBusy(false);
    }
  }, [discoveryApi, onSignInSuccess]);

  const signInMicrosoft = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      clearSignedOut();
      const signedIn = await completeSignIn(
        microsoftAuthApi,
        onSignInSuccess,
        { instantPopup: true },
      );
      if (!signedIn) {
        throw new Error(
          'Microsoft Entra ID did not return a Backstage identity. Check auth.providers.microsoft and the Azure redirect URI.',
        );
      }
    } catch (err: any) {
      setError(err?.message || String(err));
      setBusy(false);
    }
  }, [microsoftAuthApi, onSignInSuccess]);

  const year = new Date().getFullYear();

  return (
    <div className="nh44-login-screen">
      <section
        className="nh44-login-slider"
        onMouseEnter={() => {
          paused.current = true;
        }}
        onMouseLeave={() => {
          paused.current = false;
        }}
      >
        <div className="nh44-login-atmosphere" aria-hidden="true">
          <div className="nh44-login-grid" />
          <div className="nh44-login-lane" />
        </div>

        <header className="nh44-login-hero-brand">
          <p className="nh44-login-hero-name">NH44</p>
          <p className="nh44-login-hero-tag">Internal Developer Portal</p>
        </header>

        <div className="nh44-login-stage">
          {SLIDES.map((slide, slideIndex) => (
            <article
              key={slide.kicker}
              className={`nh44-login-slide ${
                slideIndex === index ? 'is-on' : ''
              }`}
            >
              <p className="nh44-login-kicker">{slide.kicker}</p>
              <h1>{slide.title}</h1>
              <p className="nh44-login-lede">{slide.body}</p>
              <div className="nh44-login-facts">
                {slide.facts.map(([title, copy]) => (
                  <div className="nh44-login-fact" key={title}>
                    <strong>{title}</strong>
                    <p>{copy}</p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>

        <div className="nh44-login-dots" role="tablist" aria-label="Slides">
          {SLIDES.map((slide, slideIndex) => (
            <button
              key={slide.kicker}
              type="button"
              className={slideIndex === index ? 'is-on' : ''}
              aria-label={`Show slide ${slideIndex + 1}`}
              aria-selected={slideIndex === index}
              onClick={() => setIndex(slideIndex)}
            />
          ))}
        </div>
      </section>

      <aside className="nh44-login-pane">
        <div className="nh44-login-pane-inner">
          <div className="nh44-login-brand">
            <img
              src="/NH44_logo.png"
              alt=""
              width={72}
              height={72}
              decoding="async"
            />
            <p className="nh44-login-brand-name">NH44</p>
            <h2>Sign In</h2>
          </div>

          <p className="nh44-login-copy">
            {guestEnabled
              ? 'Continue as a local guest, or sign in with Microsoft Entra ID.'
              : 'Sign in with Microsoft Entra ID using your Toyota Kirloskar account.'}
          </p>

          <div className="nh44-login-actions">
            {guestEnabled && (
              <button
                type="button"
                className="nh44-login-btn nh44-login-btn-primary"
                onClick={signInGuest}
                disabled={busy}
              >
                <span className="nh44-login-btn-mark" aria-hidden="true">
                  G
                </span>
                {busy ? 'Signing in…' : 'Continue as guest'}
              </button>
            )}
            <button
              type="button"
              className={`nh44-login-btn${
                guestEnabled ? '' : ' nh44-login-btn-primary'
              }`}
              onClick={signInMicrosoft}
              disabled={busy}
            >
              <span className="nh44-login-btn-mark" aria-hidden="true">
                M
              </span>
              {busy ? 'Signing in…' : 'Sign in with Microsoft'}
            </button>
          </div>

          {error && <p className="nh44-login-error">{error}</p>}

          <p className="nh44-login-meta">
            {guestEnabled ? (
              <>
                Local guest session. Microsoft redirect URI:{' '}
                <code>
                  http://localhost:7007/api/auth/microsoft/handler/frame
                </code>
              </>
            ) : (
              <>
                Microsoft redirect URI:{' '}
                <code>
                  https://api-dev.devex.nh44.tkm.co.in/api/auth/microsoft/handler/frame
                </code>
              </>
            )}
          </p>

          <footer className="nh44-login-legal">
            <div className="nh44-login-legal-links">
              <button
                type="button"
                className="nh44-login-legal-link"
                onClick={() => openLegal('Terms & Conditions', TERMS)}
              >
                Terms & Conditions
              </button>
              <button
                type="button"
                className="nh44-login-legal-link"
                onClick={() => openLegal('Privacy Policy', PRIVACY)}
              >
                Privacy Policy
              </button>
            </div>
            <p className="nh44-login-legal-copy">
              © {year} NH44 - IDP. Internal Developer Portal. All rights
              reserved.
            </p>
          </footer>
        </div>
      </aside>

      <dialog
        ref={dialogRef}
        className="nh44-login-dialog"
        onClose={() => setDialog(null)}
      >
        {dialog && (
          <>
            <div className="nh44-login-dialog-body">
              <h3>{dialog.title}</h3>
              {dialog.paragraphs.map(text => (
                <p key={text}>{text}</p>
              ))}
            </div>
            <div className="nh44-login-dialog-actions">
              <button type="button" onClick={closeLegal}>
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
};
