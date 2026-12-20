import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UserIdentity } from '@backstage/core-components';
import {
  SignInPageProps,
  configApiRef,
  discoveryApiRef,
  microsoftAuthApiRef,
  useApi,
} from '@backstage/core-plugin-api';
import { GuestIdentity } from './guestIdentity';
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

/**
 * NH44 branded sign-in — Microsoft Entra ID; Guest only when configured (localhost).
 */
export const Nh44GuestSignInPage = ({ onSignInSuccess }: SignInPageProps) => {
  const microsoftAuthApi = useApi(microsoftAuthApiRef);
  const discoveryApi = useApi(discoveryApiRef);
  const configApi = useApi(configApiRef);
  const guestEnabled = useMemo(
    () => Boolean(configApi.getOptionalConfig('auth.providers.guest')),
    [configApi],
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

  // Restore an existing Microsoft session after OAuth popup / page reload.
  useEffect(() => {
    if (restored.current) {
      return;
    }
    restored.current = true;
    let cancelled = false;

    (async () => {
      try {
        const identityResponse = await microsoftAuthApi.getBackstageIdentity({
          optional: true,
        });
        if (!identityResponse || cancelled) {
          return;
        }
        const profile = await microsoftAuthApi.getProfile();
        if (cancelled) {
          return;
        }
        onSignInSuccess(
          UserIdentity.create({
            identity: identityResponse.identity,
            profile,
            authApi: microsoftAuthApi,
          }),
        );
      } catch {
        // No prior Microsoft session — stay on the sign-in screen.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [microsoftAuthApi, onSignInSuccess]);

  const openLegal = (title: string, paragraphs: string[]) => {
    setDialog({ title, paragraphs });
  };

  const closeLegal = () => {
    dialogRef.current?.close();
    setDialog(null);
  };

  const signInMicrosoft = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const identityResponse = await microsoftAuthApi.getBackstageIdentity({
        instantPopup: true,
      });
      if (!identityResponse) {
        throw new Error(
          'Microsoft Entra ID did not return a Backstage identity. Check auth.providers.microsoft and the Azure redirect URI.',
        );
      }
      const profile = await microsoftAuthApi.getProfile();
      onSignInSuccess(
        UserIdentity.create({
          identity: identityResponse.identity,
          profile,
          authApi: microsoftAuthApi,
        }),
      );
    } catch (err: any) {
      setError(err?.message || String(err));
      setBusy(false);
    }
  }, [microsoftAuthApi, onSignInSuccess]);

  const signInGuest = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const guest = new GuestIdentity(discoveryApi);
      await guest.start();
      onSignInSuccess(guest);
    } catch (err: any) {
      setError(err?.message || String(err));
      setBusy(false);
    }
  }, [discoveryApi, onSignInSuccess]);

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
              ? 'Sign in with Microsoft Entra ID, or continue as Guest for local UI testing.'
              : 'Sign in with Microsoft Entra ID using your Toyota Kirloskar account.'}
          </p>

          <div className="nh44-login-actions">
            <button
              type="button"
              className="nh44-login-btn nh44-login-btn-primary"
              onClick={signInMicrosoft}
              disabled={busy}
            >
              <span className="nh44-login-btn-mark" aria-hidden="true">
                M
              </span>
              {busy ? 'Signing in…' : 'Sign in with Microsoft'}
            </button>
            {guestEnabled && (
              <button
                type="button"
                className="nh44-login-btn"
                onClick={signInGuest}
                disabled={busy}
              >
                <span className="nh44-login-btn-mark" aria-hidden="true">
                  G
                </span>
                Continue as Guest
              </button>
            )}
          </div>

          {error && <p className="nh44-login-error">{error}</p>}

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
